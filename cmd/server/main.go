// Command server runs the application: API + embedded SPA.
package main

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/mrizkihidayat66/go-react-boilerplate/internal/config"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/database"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/httpapi"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/logging"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/services"
	"github.com/mrizkihidayat66/go-react-boilerplate/internal/webui"
)

// migrateTimeout bounds the boot-time migration run. A migration blocked
// on a lock or a dead connection must fail startup with a diagnostic
// instead of hanging forever.
const migrateTimeout = 2 * time.Minute

func main() {
	// -healthcheck performs a self-probe and exits 0/1 — used by the
	// Docker healthcheck (scratch images have no curl).
	healthcheckFlag := flag.Bool("healthcheck", false, "probe /healthz and exit")
	flag.Parse()

	if *healthcheckFlag {
		os.Exit(runHealthcheck())
	}

	if err := run(); err != nil {
		slog.Default().Error("fatal", "error", err)
		os.Exit(1)
	}
}

// runHealthcheck probes the local /healthz endpoint and returns the
// process exit code.
//
// A probe must fail fast: without a timeout a hung server leaves the
// container healthcheck waiting until the runtime's own timeout, and the
// failure is indistinguishable from a slow start.
func runHealthcheck() int {
	cfg, err := config.Load()
	if err != nil {
		return 1
	}

	ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet,
		fmt.Sprintf("http://127.0.0.1:%d/healthz", cfg.Port), nil)
	if err != nil {
		return 1
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return 1
	}
	_, copyErr := io.Copy(io.Discard, resp.Body)
	closeErr := resp.Body.Close()
	if copyErr != nil || closeErr != nil {
		return 1
	}
	if resp.StatusCode != http.StatusOK {
		return 1
	}
	return 0
}

func run() (err error) {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	logger := logging.New(cfg.ParseLogLevel(), cfg.LogJSON || cfg.IsProd())
	slog.SetDefault(logger)
	logger.Info("starting", "app", cfg.AppName, "env", cfg.Env, "version", httpapi.Version)

	db, err := database.Open(cfg.DBDriver, cfg.DSN(), cfg.DBMaxOpen, cfg.DBMaxIdle)
	if err != nil {
		return err
	}
	// Close the pool on every return path. Deferred functions run LIFO, so
	// this runs after the pruner's stop function registered below, and on
	// the shutdown path it runs after srv.Shutdown has drained requests.
	defer func() {
		if closeErr := database.Close(db); closeErr != nil {
			err = errors.Join(err, closeErr)
		}
	}()

	if cfg.AutoMigrate {
		ctx, cancel := context.WithTimeout(context.Background(), migrateTimeout)
		migrateErr := database.Migrate(ctx, db)
		cancel()
		if migrateErr != nil {
			return migrateErr
		}
	}

	// Services.
	userSvc := services.NewUserService(db)
	authSvc := services.NewAuthService(db, cfg.SessionTTL)

	// Background: periodically delete expired sessions for all users
	// (per-request renewal only touches active users).
	stopPruner := authSvc.StartPruner(context.Background(), time.Hour)
	defer stopPruner()

	// HTTP.
	api, err := httpapi.NewAPI(cfg, userSvc, authSvc, services.NewValidator())
	if err != nil {
		return err
	}

	spa, err := webui.Handler()
	if err != nil {
		return err
	}

	root := http.NewServeMux()
	root.Handle("/api/", api.Handler())
	root.Handle("/healthz", api.Handler())
	root.Handle("/", api.SecureHeaders(spa))

	srv := &http.Server{
		Addr:              cfg.Addr(),
		Handler:           root,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      60 * time.Second,
		IdleTimeout:       120 * time.Second,
	}

	// Graceful shutdown.
	errCh := make(chan error, 1)
	go func() {
		logger.Info("listening", "addr", cfg.Addr())
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			errCh <- err
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)

	select {
	case err := <-errCh:
		return err
	case <-stop:
		logger.Info("shutting down")
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(ctx)
	}
}
