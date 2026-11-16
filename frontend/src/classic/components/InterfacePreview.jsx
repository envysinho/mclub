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

function NextPreview() {
  const tones = ["#efeeec", "#d9dcdf", "#6f747a", "#2b2d31"];
  return (
    <div className="flex h-full w-full gap-1.5 overflow-hidden rounded-xl p-1.5" style={{ background: "#f4f4f3" }}>
      <div className="flex w-[12%] flex-col items-center gap-1.5 rounded-lg py-1.5" style={{ background: "#ffffff" }}>
        <div className="size-2.5 rounded-full" style={{ background: "#2b2d31" }} />
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="size-2 rounded-md" style={{ background: index === 0 ? "#d7e0e8" : "#e7e7e4" }} />
        ))}
      </div>
      <div className="flex flex-1 flex-col gap-1.5">
        <div className="h-2 w-1/3 rounded-full" style={{ background: "#1b1c1e" }} />
        <div className="grid grid-cols-4 gap-1">
          {tones.map((tone) => (
            <div key={tone} className="h-7 rounded-lg" style={{ background: tone }} />
          ))}
        </div>
        <div className="flex flex-1 gap-1">
          <div className="flex-[2] rounded-lg p-1.5" style={{ background: "#ffffff" }}>
            {Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="mb-1 flex items-center gap-1">
                <div className="h-2 w-3 rounded" style={{ background: "#f0f0ee" }} />
                <div className="h-1 flex-1 rounded-full" style={{ background: "#e7e7e4" }} />
              </div>
            ))}
          </div>
          <div className="flex flex-1 items-center justify-center rounded-lg" style={{ background: "#ffffff" }}>
            <div className="size-5 rounded-full" style={{ border: "3px solid #5d7286", borderRightColor: "#f0f0ee" }} />
          </div>
        </div>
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
