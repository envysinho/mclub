import { useCallback, useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader, type IScannerControls } from "@zxing/browser";
import {
  CheckCircle2,
  Hourglass,
  LoaderCircle,
  QrCode,
  RefreshCcw,
  ShieldX,
  type AppIcon,
} from "@/next/components/icons";
import { useAuth } from "@/contexts/AuthContext";
import { validateMembershipToken } from "@/lib/api";
import { formatDate } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { MembershipValidationResponse } from "@/types/api";

const DUPLICATE_SCAN_WINDOW_MS = 4000;
const FRONT_CAMERA_CONSTRAINTS = {
  video: {
    facingMode: { exact: "user" },
  },
};

function extractToken(value: string | null | undefined): string {
  if (!value) {
    return "";
  }

  const trimmed = String(value).trim();

  try {
    const url = new URL(trimmed);
    return url.searchParams.get("token") ?? trimmed;
  } catch {
    return trimmed;
  }
}

function formatAttendanceTime(dateString: string | null | undefined): string {
  if (!dateString) return "--";
  return new Intl.DateTimeFormat("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateString));
}

const RESULT_VISIBLE_MS = 8000;

const VIEWFINDER_CORNERS = [
  "top-0 left-0 border-t-4 border-l-4 rounded-tl-3xl",
  "top-0 right-0 border-t-4 border-r-4 rounded-tr-3xl",
  "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl",
  "bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl",
];

/** Valid → green welcome, scheduled → orange, anything else → red. */
function resultOutcome(result: MembershipValidationResponse): {
  icon: AppIcon;
  title: string;
  panel: string;
  circle: string;
  text: string;
  corner: string;
} {
  if (result.status === "PENDING") {
    return {
      icon: Hourglass,
      title: "Membresía pendiente",
      panel: "bg-ios-orange/14",
      circle: "bg-ios-orange text-white",
      text: "text-ios-orange",
      corner: "border-ios-orange",
    };
  }
  if (result.valid) {
    return {
      icon: CheckCircle2,
      title: "¡Bienvenido!",
      panel: "bg-ios-green/14",
      circle: "bg-ios-green text-white",
      text: "text-ios-green",
      corner: "border-ios-green",
    };
  }
  return {
    icon: ShieldX,
    title: "Acceso denegado",
    panel: "bg-ios-red/12",
    circle: "bg-ios-red text-white",
    text: "text-ios-red",
    corner: "border-ios-red",
  };
}

function MembershipQrContinuous() {
  const { logout, user } = useAuth();
  const isAccessUser = user?.role === "ACCESS";
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const cameraSessionRef = useRef(0);
  const isStartingCameraRef = useRef(false);
  const isValidatingRef = useRef(false);
  const recentScanRef = useRef({ token: "", scannedAt: 0 });
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanMessage, setScanMessage] = useState("Iniciando cámara...");
  const [result, setResult] = useState<MembershipValidationResponse | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isValidating, setIsValidating] = useState(false);

  const handleUnauthorized = useCallback(() => {
    logout();
  }, [logout]);

  const stopCamera = useCallback(() => {
    cameraSessionRef.current += 1;
    isStartingCameraRef.current = false;
    controlsRef.current?.stop();
    controlsRef.current = null;
    setIsScanning(false);
  }, []);

  const validateScannedValue = useCallback(
    async (rawValue: string) => {
      const nextToken = extractToken(rawValue);
      if (!nextToken) {
        setValidationError("No se pudo leer un token válido.");
        setScanMessage("Muestra nuevamente el QR frente a la cámara.");
        return;
      }

      const now = Date.now();
      const recentScan = recentScanRef.current;
      const isDuplicate =
        recentScan.token === nextToken &&
        now - recentScan.scannedAt < DUPLICATE_SCAN_WINDOW_MS;

      if (isValidatingRef.current || isDuplicate) {
        return;
      }

      recentScanRef.current = { token: nextToken, scannedAt: now };
      isValidatingRef.current = true;
      setIsValidating(true);
      setValidationError(null);
      setScanMessage("Validando membresía...");

      try {
        const response = await validateMembershipToken(
          { token: nextToken },
          handleUnauthorized
        );
        setResult(response);
        setScanMessage(
          response.valid
            ? "Acceso validado. Listo para el siguiente QR."
            : "QR leído. Revisa el estado de la membresía."
        );
      } catch (err) {
        setResult(null);
        setValidationError(
          err instanceof Error ? err.message : "Error al validar el token"
        );
        setScanMessage("No se pudo validar el QR. Listo para intentar de nuevo.");
      } finally {
        isValidatingRef.current = false;
        setIsValidating(false);
      }
    },
    [handleUnauthorized]
  );

  const startCamera = useCallback(async () => {
    if (!videoRef.current || controlsRef.current || isStartingCameraRef.current) {
      return;
    }

    const sessionId = cameraSessionRef.current + 1;
    cameraSessionRef.current = sessionId;
    isStartingCameraRef.current = true;
    setCameraError(null);
    setScanMessage("Buscando cámara...");

    try {
      const reader = new BrowserMultiFormatReader();
      const controls = await reader.decodeFromConstraints(
        FRONT_CAMERA_CONSTRAINTS,
        videoRef.current,
        (decoded, error) => {
          if (decoded) {
            validateScannedValue(decoded.getText());
            return;
          }

          if (error && String(error).toLowerCase().includes("notfound")) {
            setScanMessage((currentMessage) =>
              currentMessage === "Validando membresía..."
                ? currentMessage
                : "Apunta la cámara hacia el QR de la membresía."
            );
          }
        }
      );
      if (cameraSessionRef.current !== sessionId) {
        controls.stop();
        return;
      }

      controlsRef.current = controls;
      setIsScanning(true);
      setScanMessage("Apunta la cámara hacia el QR de la membresía.");
    } catch (error) {
      if (cameraSessionRef.current !== sessionId) {
        return;
      }

      controlsRef.current = null;
      setIsScanning(false);
      setCameraError(
        error instanceof Error ? error.message : "No se pudo iniciar la cámara"
      );
      setScanMessage("La cámara no está disponible.");
    } finally {
      if (cameraSessionRef.current === sessionId) {
        isStartingCameraRef.current = false;
      }
    }
  }, [validateScannedValue]);

  useEffect(() => {
    startCamera();
    return () => stopCamera();
  }, [startCamera, stopCamera]);

  // Kiosk: after a while the result clears so the next member sees the instructions again.
  useEffect(() => {
    if (!result && !validationError) return undefined;
    const timeout = setTimeout(() => {
      setResult(null);
      setValidationError(null);
      setScanMessage("Apunta la cámara hacia el QR de la membresía.");
    }, RESULT_VISIBLE_MS);
    return () => clearTimeout(timeout);
  }, [result, validationError]);

  const outcome = result ? resultOutcome(result) : null;
  const OutcomeIcon = outcome?.icon;

  return (
    // One screen, no scroll: camera + result side by side on tablets, stacked on phones.
    <div
      className={cn(
        "grid min-h-[24rem] grid-rows-[minmax(0,1fr)_auto] gap-3 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:grid-rows-1 lg:gap-4",
        isAccessUser
          ? "h-[calc(100dvh-6.5rem)] sm:h-[calc(100dvh-7rem)]"
          : "h-[calc(100dvh-13rem)] sm:h-[calc(100dvh-13.5rem)] lg:h-[calc(100dvh-7.5rem)]"
      )}
    >
      <div className="relative min-h-0 overflow-hidden rounded-3xl bg-black shadow-soft">
        <video ref={videoRef} className="absolute inset-0 size-full object-cover" muted playsInline />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[min(60%,20rem)] -translate-x-1/2 -translate-y-1/2"
        >
          {VIEWFINDER_CORNERS.map((corner) => (
            <span
              key={corner}
              className={cn(
                "absolute size-10 transition-colors",
                outcome ? outcome.corner : isScanning ? "border-white" : "border-white/25",
                corner
              )}
            />
          ))}
        </div>

        <div className="glass absolute top-3 left-3 flex h-9 items-center gap-2 rounded-full px-3.5 text-sm font-medium text-white dark:text-white">
          {isValidating ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <span className={cn("size-2 rounded-full", isScanning ? "animate-pulse bg-ios-green" : "bg-white/40")} />
          )}
          {isValidating ? "Validando" : isScanning ? "Cámara activa" : "Sin cámara"}
        </div>

        {cameraError && (
          <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-gradient-to-t from-black/70 to-transparent px-4 pt-10 pb-4 text-center">
            <p className="text-sm font-medium text-ios-red" role="alert">
              {cameraError}
            </p>
            <button
              type="button"
              onClick={startCamera}
              className="glass flex h-11 items-center gap-2 rounded-full px-5 text-base font-medium text-white transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring dark:text-white"
            >
              <RefreshCcw className="size-4" />
              Reintentar
            </button>
          </div>
        )}
      </div>

      <div
        aria-live="polite"
        className={cn(
          "flex min-h-0 flex-col items-center justify-center gap-3 rounded-3xl p-5 text-center shadow-soft transition-colors duration-300 sm:p-6 lg:gap-4",
          outcome ? outcome.panel : "bg-card"
        )}
      >
        {outcome && result && OutcomeIcon ? (
          <>
            <span className={cn("flex size-16 items-center justify-center rounded-full lg:size-24", outcome.circle)}>
              <OutcomeIcon className="size-9 lg:size-14" weight="fill" />
            </span>
            <div className="min-w-0 space-y-1">
              <p className={cn("text-sm font-semibold uppercase tracking-wide", outcome.text)}>{outcome.title}</p>
              <h2 className="text-2xl leading-tight font-bold tracking-tight break-words lg:text-4xl">
                {result.clientName}
              </h2>
              <p className="text-base text-muted-foreground">
                {result.planName} · vence {formatDate(result.endDate)}
              </p>
            </div>
            <p className="text-sm text-muted-foreground">
              {result.attendance
                ? `Asistencia registrada a las ${formatAttendanceTime(result.attendance.checkedInAt)}`
                : result.message}
            </p>
          </>
        ) : validationError ? (
          <>
            <span className="flex size-16 items-center justify-center rounded-full bg-ios-red/12 text-ios-red lg:size-24">
              <ShieldX className="size-9 lg:size-14" weight="fill" />
            </span>
            <p className="text-lg font-semibold">{validationError}</p>
            <p className="text-sm text-muted-foreground">Muestra el QR otra vez.</p>
          </>
        ) : (
          <>
            <span className="flex size-16 items-center justify-center rounded-full bg-ios-indigo/12 text-ios-indigo lg:size-24">
              <QrCode className="size-9 lg:size-14" weight="fill" />
            </span>
            <h2 className="text-xl font-bold tracking-tight lg:text-3xl">Muestra tu QR a la cámara</h2>
            <p className="text-sm text-muted-foreground lg:text-base">{scanMessage}</p>
          </>
        )}
      </div>
    </div>
  );
}

export default MembershipQrContinuous;
