import { Clock, House, Package, Plus, QrCode, ShoppingBag, Users, Wallet } from "lucide-react";

// Schematic, data-free mini previews of each interface. Fixed colors on purpose so the
// thumbnails look the same regardless of the current light/dark theme.

function ClassicPreview() {
  return (
    <div className="flex h-full w-full overflow-hidden rounded-xl" style={{ background: "#0d1017" }}>
      <div className="flex w-[28%] flex-col gap-1.5 p-2" style={{ background: "#0a0d12", borderRight: "1px solid #ffffff1a" }}>
        <div className="mb-1 h-2 w-3/4 rounded-sm" style={{ background: "#ffffff55" }} />
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="h-1.5 rounded-sm"
            style={{ background: index === 0 ? "#ffffff40" : "#ffffff18", width: `${70 - index * 5}%` }}
          />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-2">
        <div className="grid grid-cols-4 gap-1">
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="h-6 rounded-sm" style={{ border: "1px solid #ffffff1f", background: "#0a0d12" }} />
          ))}
        </div>
        <div className="flex-1 rounded-sm" style={{ border: "1px solid #ffffff1f", background: "#0a0d12" }}>
          {Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="mx-1.5 mt-1.5 h-1 rounded-sm" style={{ background: "#ffffff1a" }} />
          ))}
        </div>
      </div>
    </div>
  );
}

const GLASS = {
  background: "linear-gradient(180deg, rgb(255 255 255 / 0.55), rgb(255 255 255 / 0.28))",
  backdropFilter: "blur(14px) saturate(180%)",
  WebkitBackdropFilter: "blur(14px) saturate(180%)",
  border: "1px solid rgb(255 255 255 / 0.65)",
  boxShadow: "inset 0 1px 0 rgb(255 255 255 / 0.9), 0 10px 24px -12px rgb(40 20 70 / 0.35)",
};

const NEXT_CARDS = [
  { icon: Users, label: "Activos", value: "128", color: "#248a3d" },
  { icon: Clock, label: "Por vencer", value: "7", color: "#c93400" },
  { icon: ShoppingBag, label: "Ventas hoy", value: "S/ 340", color: "#0066d6" },
  { icon: Wallet, label: "Caja", value: "S/ 1.2k", color: "#8944ab" },
];

function NextPreview() {
  // Liquid Glass look of the new interface: translucent cards and a floating glass tab bar
  // over a soft colored backdrop.
  return (
    <div
      className="relative flex h-full w-full flex-col gap-[4%] overflow-hidden rounded-xl p-[4%] text-[#1c1c1e]"
      style={{
        background:
          "radial-gradient(circle at 12% 18%, #c4a1ff 0, transparent 42%), radial-gradient(circle at 88% 22%, #8ec5ff 0, transparent 44%), radial-gradient(circle at 70% 100%, #ffb3d1 0, transparent 50%), radial-gradient(circle at 10% 95%, #9ee6c0 0, transparent 40%), #f2f2f7",
      }}
    >
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold tracking-tight">Inicio</span>
        <span className="flex size-6 items-center justify-center rounded-full text-[9px] font-semibold" style={GLASS}>
          M
        </span>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-[3%]">
        {NEXT_CARDS.map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="flex flex-col justify-between rounded-2xl px-2.5 py-2" style={GLASS}>
            <span className="flex items-center gap-1 text-[9px] font-semibold" style={{ color }}>
              <Icon className="size-3" strokeWidth={2.5} />
              {label}
            </span>
            <span className="text-base leading-none font-bold tracking-tight tabular-nums">{value}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1.5 pb-[1%]">
        <div className="flex flex-1 items-center justify-around rounded-full p-1" style={GLASS}>
          {[House, Users, Package, QrCode].map((Icon, index) => (
            <span
              key={index}
              className="flex h-6 w-[22%] items-center justify-center rounded-full"
              style={index === 0 ? { background: "rgb(137 68 171 / 0.16)", color: "#8944ab" } : { color: "#3a3a3c" }}
            >
              <Icon className="size-3.5" strokeWidth={2.25} />
            </span>
          ))}
        </div>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full text-[#8944ab]" style={GLASS}>
          <Plus className="size-4" strokeWidth={2.5} />
        </span>
      </div>
    </div>
  );
}

function InterfacePreview({ variant }) {
  return (
    <div className="aspect-[16/10] w-full" aria-hidden="true">
      {variant === "next" ? <NextPreview /> : <ClassicPreview />}
    </div>
  );
}

export default InterfacePreview;
