import { useRef, useState } from "react";
import { ClipboardCopy, Download, SendHorizontal } from "@/next/components/icons";
import QRCode from "react-qr-code";
import { Button } from "@/next/components/ui/button";
import { Badge } from "@/next/components/ui/badge";
import { formatDate } from "@/lib/constants";
import type { CreateMembershipQrLinkRequest, MembershipQrLinkResponse } from "@/types/api";

const QR_IMAGE_SIZE = 240;
const QR_CODE_SIZE = 208;
const QR_IMAGE_PADDING = (QR_IMAGE_SIZE - QR_CODE_SIZE) / 2;

function normalizeWhatsappPhone(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }

  const digits = String(phone).replace(/\D/g, "");

  if (digits.length === 9) {
    return `51${digits}`;
  }

  if (digits.startsWith("51") && digits.length >= 11) {
    return digits;
  }

  return null;
}

function firstName(fullName: string | null | undefined): string {
  return String(fullName || "").trim().split(/\s+/)[0] || "usuario";
}

function formatDateOnly(dateString: string | null | undefined): string {
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("es-PE", {
    dateStyle: "medium",
  }).format(new Date(dateString));
}

function startsInTheFuture(dateString: string | null | undefined): boolean {
  if (!dateString) {
    return false;
  }

  const startDate = new Date(dateString);
  if (Number.isNaN(startDate.getTime())) {
    return false;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return startDate.getTime() > today.getTime();
}

/** `minimal`: only the QR and the WhatsApp button (client detail). */
/** What the card shows: a membership just assigned/renewed, a client's active one, or a validated QR. */
export type QrMembership = {
  membershipId?: number | null;
  clientName?: string | null;
  clientPhone?: string | null;
  planName?: string | null;
  accessToken?: string | null;
  qrPayload?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  valid?: boolean | null;
};

type MembershipQrCardProps = {
  membership?: QrMembership | null;
  onCopyToken?: (token: string) => void;
  onCreateQrLink?: (membershipId: number, data: Partial<CreateMembershipQrLinkRequest>) => Promise<MembershipQrLinkResponse>;
  minimal?: boolean;
};

function MembershipQrCard({ membership, onCopyToken, onCreateQrLink, minimal = false }: MembershipQrCardProps) {
  const qrRef = useRef<HTMLDivElement>(null);
  const [shareStatus, setShareStatus] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const accessToken = String(membership?.accessToken || membership?.qrPayload || "").trim();
  const qrPayload = String(membership?.qrPayload || accessToken).trim();
  const isValid = membership?.valid ?? Boolean(qrPayload);
  const isFutureMembership = !isValid && startsInTheFuture(membership?.startDate);
  const whatsappPhone = normalizeWhatsappPhone(membership?.clientPhone);

  const buildShareMessage = (downloadUrl: string) => {
    if (!membership) {
      return "";
    }

    const clientFirstName = firstName(membership.clientName);

    return [
      `Bienvenido(a) ${clientFirstName} M CLUB GYM.`,
      "",
      "Es un placer darte la bienvenida a nuestra comunidad.",
      "",
      "A partir de hoy, formas parte de un espacio diseñado para quienes buscan superarse, cuidar su bienestar y entrenar con excelencia. Nuestro compromiso es brindarte un ambiente de calidad y el acompañamiento necesario para que alcances tus objetivos.",
      "",
      "Gracias por confiar en M CLUB GYM. Estamos encantados de ser parte de tu transformación.",
      "",
      "Tu mejor versión comienza hoy.",
      "",
      `Obtén tu QR de acceso aquí: ${downloadUrl}`,
      "Recuerda que este link solo dura 15 minutos.",
    ].join("\n");
  };

  const buildWhatsappUrl = (downloadUrl: string) => {
    const text = encodeURIComponent(buildShareMessage(downloadUrl));
    return whatsappPhone ? `https://wa.me/${whatsappPhone}?text=${text}` : `https://wa.me/?text=${text}`;
  };

  const getQrSvgText = () => {
    if (!qrRef.current || !membership) {
      return "";
    }

    const svg = qrRef.current.querySelector("svg");
    if (!svg) {
      return "";
    }

    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    clone.setAttribute("width", String(QR_CODE_SIZE));
    clone.setAttribute("height", String(QR_CODE_SIZE));

    const serializer = new XMLSerializer();
    return serializer.serializeToString(clone);
  };

  const createQrPngFile = async () => {
    const svgText = getQrSvgText();
    if (!svgText) {
      return null;
    }

    const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    try {
      const image = new Image();
      image.decoding = "async";
      const imageLoaded = new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
      });
      image.src = svgUrl;
      await imageLoaded;

      const canvas = document.createElement("canvas");
      canvas.width = QR_IMAGE_SIZE;
      canvas.height = QR_IMAGE_SIZE;
      const context = canvas.getContext("2d");
      if (!context) {
        return null;
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, QR_IMAGE_SIZE, QR_IMAGE_SIZE);
      context.drawImage(image, QR_IMAGE_PADDING, QR_IMAGE_PADDING, QR_CODE_SIZE, QR_CODE_SIZE);

      const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!pngBlob) {
        return null;
      }

      return new File([pngBlob], `membresia-${membership?.membershipId}.png`, { type: "image/png" });
    } finally {
      URL.revokeObjectURL(svgUrl);
    }
  };

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  const downloadQr = () => {
    const svgText = getQrSvgText();
    if (!svgText) {
      return;
    }

    const blob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
    downloadBlob(blob, `membresia-${membership?.membershipId}.svg`);
  };

  const sendByWhatsapp = async () => {
    setShareStatus("");
    setIsSharing(true);
    const whatsappWindow = window.open("about:blank", "_blank");
    if (whatsappWindow) {
      whatsappWindow.opener = null;
    }

    try {
      const qrFile = await createQrPngFile();
      if (!qrFile) {
        throw new Error("No se pudo generar la imagen del QR");
      }

      if (membership?.membershipId == null) {
        throw new Error("No se pudo generar la imagen del QR");
      }

      const imageBase64 = await blobToDataUrl(qrFile);
      const response = await onCreateQrLink?.(membership.membershipId, {
        accessToken,
        filename: qrFile.name,
        imageBase64,
      });

      if (!response?.downloadUrl) {
        throw new Error("No se pudo generar el link temporal del QR");
      }

      const whatsappUrl = buildWhatsappUrl(response.downloadUrl);
      if (whatsappWindow) {
        whatsappWindow.location.href = whatsappUrl;
      }
      setShareStatus(
        whatsappWindow
          ? "WhatsApp se abrió con el link temporal del QR."
          : "Activa las ventanas emergentes para abrir WhatsApp. El link temporal del QR ya fue generado."
      );
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
      if (whatsappWindow) {
        whatsappWindow.close();
      }
      setShareStatus(
        err instanceof Error ? err.message : "No se pudo preparar el envío por WhatsApp."
      );
    } finally {
      setIsSharing(false);
    }
  };

  if (!membership) {
    return null;
  }

  if (!qrPayload) {
    return (
      <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
        No se pudo generar el QR porque la membresía no tiene token de acceso.
      </div>
    );
  }

  if (minimal) {
    return (
      <div className="flex flex-col items-center gap-5">
        <div ref={qrRef} className="rounded-[1.75rem] bg-white p-5 shadow-soft">
          <QRCode
            value={qrPayload}
            size={QR_CODE_SIZE}
            bgColor="#ffffff"
            fgColor="#0a0d12"
            style={{ height: `${QR_CODE_SIZE}px`, width: `${QR_CODE_SIZE}px` }}
          />
        </div>
        <button
          type="button"
          onClick={sendByWhatsapp}
          disabled={isSharing}
          className="glass inline-flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-medium text-[#1a9e4b] transition-transform outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 dark:text-[#25d366]"
        >
          <SendHorizontal className="size-4" weight="fill" />
          {isSharing ? "Preparando..." : "Enviar por WhatsApp"}
        </button>
        {shareStatus ? <p className="text-center text-[13px] text-muted-foreground">{shareStatus}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border bg-background p-4">
      <div className="flex justify-center" ref={qrRef}>
        <div className="flex size-60 shrink-0 items-center justify-center rounded-2xl bg-white p-4 shadow-sm ring-1 ring-border">
          <QRCode
            value={qrPayload}
            size={QR_CODE_SIZE}
            bgColor="#ffffff"
            fgColor="#0a0d12"
            style={{ height: `${QR_CODE_SIZE}px`, width: `${QR_CODE_SIZE}px` }}
          />
        </div>
      </div>

      <div className="mx-auto w-full max-w-sm space-y-3">
        <div className="space-y-1 text-center">
          <Badge
            variant={isValid || isFutureMembership ? "default" : "destructive"}
            className={
              isFutureMembership
                ? "mx-auto w-fit bg-amber-500/15 text-amber-700 hover:bg-amber-500/15"
                : "mx-auto w-fit"
            }
          >
            {isValid
              ? "Token activo"
              : isFutureMembership
                ? `Token vigente desde: ${formatDateOnly(membership.startDate)}`
                : "Token no válido"}
          </Badge>
          <h3 className="text-lg font-semibold leading-tight">{membership.clientName}</h3>
          <p className="text-sm text-muted-foreground">Plan {membership.planName}</p>
          <p className="text-sm text-muted-foreground">
            Vigencia: {formatDate(membership.startDate)} - {formatDate(membership.endDate)}
          </p>
        </div>

        <div className="rounded-lg border bg-muted/40 p-3">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">Token</p>
          <p className="mt-1 break-all text-sm font-mono">{accessToken}</p>
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" variant="outline" onClick={() => onCopyToken?.(accessToken)}>
            <ClipboardCopy className="size-4" />
            Copiar token
          </Button>
          <Button type="button" variant="outline" onClick={downloadQr}>
            <Download className="size-4" />
            Descargar QR
          </Button>
          <Button type="button" onClick={sendByWhatsapp} disabled={isSharing}>
            <SendHorizontal className="size-4" />
            Enviar
          </Button>
        </div>
        {shareStatus ? (
          <p className="text-center text-xs text-muted-foreground">{shareStatus}</p>
        ) : null}
      </div>
    </div>
  );
}

export default MembershipQrCard;
