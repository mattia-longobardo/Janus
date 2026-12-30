// The map box and its loading state, shared by the page and the editor so the layout never shifts while a view loads.
export const MAP_BOX_CLASS = "relative h-[calc(100dvh-250px)] min-h-[420px] overflow-hidden rounded-[14px] border border-line md:min-h-[560px]";

export function MapPlaceholder({ toolbar = false }: { toolbar?: boolean }) {
  return (
    <div role="status" aria-label="Loading the map">
      {toolbar && <div className="mb-4 h-11" />}
      <div className={`${MAP_BOX_CLASS} grid place-content-center bg-canvas text-sm text-text2`}>Loading the map…</div>
    </div>
  );
}
