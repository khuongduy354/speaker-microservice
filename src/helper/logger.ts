type LogLevel = "debug" | "info" | "warn" | "error";
type LogFormat = "pretty" | "json";

const LOG_LEVELS: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const LEVEL_COLOR: Record<LogLevel, string> = {
  debug: "\u001b[90m",
  info: "\u001b[36m",
  warn: "\u001b[33m",
  error: "\u001b[31m",
};

const ANSI_RESET = "\u001b[0m";

function parseLogLevel(rawLevel: string | undefined): LogLevel {
  const normalized = (rawLevel ?? "info").trim().toLowerCase();
  if (
    normalized === "debug" ||
    normalized === "info" ||
    normalized === "warn" ||
    normalized === "error"
  ) {
    return normalized;
  }

  return "info";
}

function parseLogFormat(rawFormat: string | undefined): LogFormat {
  const normalized = (rawFormat ?? "pretty").trim().toLowerCase();
  if (normalized === "json" || normalized === "pretty") {
    return normalized;
  }

  return "pretty";
}

function serializeContext(value: unknown): unknown {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
    };
  }

  return value;
}

const activeLogLevel = parseLogLevel(process.env.LOG_LEVEL);
const activeLogFormat = parseLogFormat(process.env.LOG_FORMAT);
const colorsEnabled = process.stdout.isTTY && process.env.NO_COLOR !== "1";

export function getActiveLogLevel(): LogLevel {
  return activeLogLevel;
}

export function getActiveLogFormat(): LogFormat {
  return activeLogFormat;
}

function colorize(text: string, level: LogLevel): string {
  if (!colorsEnabled) {
    return text;
  }

  return `${LEVEL_COLOR[level]}${text}${ANSI_RESET}`;
}

function formatPrettyLog(
  level: LogLevel,
  scope: string,
  message: string,
  context?: LogContext,
): string {
  const timestamp = new Date().toISOString();
  const header = `${timestamp} ${level.toUpperCase()} [${scope}] ${message}`;
  const coloredHeader = colorize(header, level);

  if (!context || Object.keys(context).length === 0) {
    return coloredHeader;
  }

  const serializedContext = Object.fromEntries(
    Object.entries(context).map(([key, value]) => [
      key,
      serializeContext(value),
    ]),
  );

  const contextText = JSON.stringify(serializedContext, null, 2);
  return `${coloredHeader}\n${contextText}`;
}

export type LogContext = Record<string, unknown>;

export function createLogger(scope: string) {
  function shouldLog(level: LogLevel): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[activeLogLevel];
  }

  function log(level: LogLevel, message: string, context?: LogContext): void {
    if (!shouldLog(level)) {
      return;
    }

    const payload: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      scope,
      message,
    };

    if (context && Object.keys(context).length > 0) {
      payload.context = Object.fromEntries(
        Object.entries(context).map(([key, value]) => [
          key,
          serializeContext(value),
        ]),
      );
    }

    const line =
      activeLogFormat === "json"
        ? JSON.stringify(payload)
        : formatPrettyLog(level, scope, message, context);

    if (level === "error") {
      console.error(line);
      return;
    }

    if (level === "warn") {
      console.warn(line);
      return;
    }

    console.log(line);
  }

  return {
    debug(message: string, context?: LogContext): void {
      log("debug", message, context);
    },
    info(message: string, context?: LogContext): void {
      log("info", message, context);
    },
    warn(message: string, context?: LogContext): void {
      log("warn", message, context);
    },
    error(message: string, context?: LogContext): void {
      log("error", message, context);
    },
  };
}
