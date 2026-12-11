import { useEffect, useRef, useState, type ReactNode } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { CheckCircle2, Hourglass, Loader2, ScanLine, ShieldX, type AppIcon } from "@/next/components/icons";
import { FormSection, SheetIntro } from "@/next/components/ios-form";
import { Button } from "@/next/components/ui/button";
import { Sheet, SheetContent } from "@/next/components/ui/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { validateMembershipToken } from "@/lib/api";
import { formatDate } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { MembershipValidationResponse } from "@/types/api";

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
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateString));
}

/** Valid → green, scheduled (PENDING) → orange, anything else → red. */
function resultStyle(result: MembershipValidationResponse): { icon: AppIcon; tint: string; title: string; note: string } {
  if (result.status === "PENDING") {
    return {
      icon: Hourglass,
      tint: "bg-ios-orange/14 text-ios-orange",
      title: "Membresía pendiente",
      note: "Existe y quedará habilitada desde la fecha de inicio.",
    };
  }
  if (result.valid) {
    return {
      icon: CheckCircle2,
      tint: "bg-ios-green/14 text-ios-green",
      title: "Acceso permitido",
      note: "Membresía habilitada. La asistencia de hoy quedó confirmada.",
    };
  }
  return {
    icon: ShieldX,
    tint: "bg-ios-red/12 text-ios-red",
    title: "Acceso denegado",
    note: "La membresía existe, pero no está habilitada para el acceso.",
  };
}

function InfoRow({ label, children }: { label: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 py-2">
      <span className="shrink-0 text-base">{label}</span>
      <span className="min-w-0 text-right text-base text-muted-foreground">{children}</span>
    </div>
  );
}

// Corner brackets of the viewfinder, drawn over the camera.
const VIEWFINDER_CORNERS = [
  "top-0 left-0 border-t-4 border-l-4 rounded-tl-3xl",
  "top-0 right-0 border-t-4 border-r-4 rounded-tr-3xl",
  "bottom-0 left-0 border-b-4 border-l-4 rounded-bl-3xl",
  "bottom-0 right-0 border-b-4 border-r-4 rounded-br-3xl",
];

/**
 * Acceso: a full-screen iOS-style scanner that fits one view without scrolling.
 * The camera fills the space, manual entry sits in one row below, and the result
 * opens as a glass card.
 */
function MembershipValidation() {
  const { logout } = useAuth();
  const videoRef = useRef<HTMLVideoElement>(null);
  const readerRef = useRef<BrowserMultiFormatReader | null>(null);
  const [token, setToken] = useState("");
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanMessage, setScanMessage] = useState("Toca para escanear el QR de la membresía");
  const [result, setResult] = useState<MembershipValidationResponse | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isValidating, setIsValidating] = useState(false);

  const handleUnauthorized = () => {
    logout();
  };

  const stopCamera = () => {
    // This version of the library has no `reset`; the camera is stopped through `controls.stop()` below.
    (readerRef.current as { reset?: () => void } | null)?.reset?.();
    readerRef.current = null;
    setIsScanning(false);
  };

  const validateToken = async (rawToken: string) => {
    const nextToken = extractToken(rawToken);
    if (!nextToken) {
      setScanError("No se pudo leer un token válido.");
      return;
    }

    setIsValidating(true);
    setScanError(null);
    try {
      const response = await validateMembershipToken({ token: nextToken }, handleUnauthorized);
      setToken("");
      setResult(response);
      setScanMessage("Toca para escanear otro QR");
    } catch (err) {
      setResult(null);
      setScanError(err instanceof Error ? err.message : "Error al validar el token");
    } finally {
      setIsValidating(false);
    }
  };

  const startCamera = async () => {
    if (!videoRef.current || isScanning) {
      return;
    }

    setScanError(null);
    setScanMessage("Buscando cámara...");
    setIsScanning(true);

    try {
      const reader = new BrowserMultiFormatReader();
      readerRef.current = reader;
      await reader.decodeFromVideoDevice(undefined, videoRef.current, (decoded, error, controls) => {
        if (decoded) {
          controls.stop();
          stopCamera();
          validateToken(decoded.getText());
        }

        if (error && String(error).toLowerCase().includes("notfound")) {
          setScanMessage("Apunta la cámara hacia el QR");
        }
      });
    } catch (error) {
      setScanError(error instanceof Error ? error.message : "No se pudo iniciar la cámara");
      stopCamera();
    }
  };

  useEffect(() => () => stopCamera(), []);

  const style = result ? resultStyle(result) : null;

  return (
    // Height = viewport minus the header row and the bottom bar, so the page never scrolls.
    <div className="flex h-[calc(100dvh-13rem)] min-h-[22rem] flex-col gap-3 sm:h-[calc(100dvh-13.5rem)] lg:h-[calc(100dvh-7.5rem)]">
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl bg-black shadow-soft">
        <video
          ref={videoRef}
          className={cn("absolute inset-0 size-full object-cover transition-opacity", isScanning ? "opacity-100" : "opacity-0")}
          muted
          playsInline
        />

        {!isScanning && (
          <button
            type="button"
            onClick={startCamera}
            disabled={isValidating}
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white/80 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            aria-label="Activar cámara"
          >
            {isValidating ? (
              <Loader2 className="size-14 animate-spin" />
            ) : (
              <ScanLine className="size-16" weight="light" />
            )}
          </button>
        )}

        {/* Viewfinder */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 aspect-square w-[min(62%,18rem)] -translate-x-1/2 -translate-y-[58%]"
        >
          {VIEWFINDER_CORNERS.map((corner) => (
            <span
              key={corner}
              className={cn(
                "absolute size-10 transition-colors",
                isScanning ? "border-white" : "border-white/25",
                corner
              )}
            />
          ))}
        </div>

        {/* Status + control over the camera */}
        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-gradient-to-t from-black/60 to-transparent px-4 pt-10 pb-4">
          <p
            className={cn("text-center text-sm font-medium", scanError ? "text-ios-red" : "text-white/85")}
            role={scanError ? "alert" : "status"}
          >
            {scanError ?? (isValidating ? "Validando..." : scanMessage)}
          </p>
          {isScanning && (
            <button
              type="button"
              onClick={stopCamera}
              className="glass h-11 rounded-full px-6 text-base font-medium text-white transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring dark:text-white"
            >
              Detener
            </button>
          )}
        </div>
      </div>

      <form
        className="flex shrink-0 items-center gap-2 rounded-2xl bg-card p-1.5 pl-4 shadow-soft"
        onSubmit={(event) => {
          event.preventDefault();
          validateToken(token);
        }}
      >
        <input
          id="manualToken"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          placeholder="O pega el token aquí"
          aria-label="Token de membresía"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground/70"
        />
        <Button type="submit" disabled={isValidating || !token.trim()} className="h-10 rounded-xl px-4 text-base">
          Validar
        </Button>
      </form>

      <Sheet
        open={Boolean(result)}
        onOpenChange={(open) => {
          if (!open) setResult(null);
        }}
      >
        <SheetContent presentation="card">
          {result && style && (
            <>
              <SheetIntro icon={style.icon} tintClass={style.tint} title={style.title} description={style.note} />
              <div className="grid grid-cols-[minmax(0,1fr)] gap-5 px-4 pb-6">
                <FormSection title="Membresía">
                  <InfoRow label="Cliente">
                    <span className="font-medium text-foreground">{result.clientName}</span>
                  </InfoRow>
                  <InfoRow label="Plan">{result.planName}</InfoRow>
                  <InfoRow label="Vigencia">
                    <span className="tabular-nums">
                      {formatDate(result.startDate)} – {formatDate(result.endDate)}
                    </span>
                  </InfoRow>
                  {result.attendance && (
                    <InfoRow label="Asistencia">
                      <span className="text-ios-green">
                        Confirmada {formatAttendanceTime(result.attendance.checkedInAt)}
                        {result.attendance.registeredByName ? ` · ${result.attendance.registeredByName}` : ""}
                      </span>
                    </InfoRow>
                  )}
                  {!result.valid && result.message && <InfoRow label="Motivo">{result.message}</InfoRow>}
                </FormSection>

                <Button
                  type="button"
                  className="h-12 w-full rounded-2xl text-base"
                  onClick={() => {
                    setResult(null);
                    startCamera();
                  }}
                >
                  <ScanLine className="size-5" />
                  Escanear otro
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

export default MembershipValidation;
