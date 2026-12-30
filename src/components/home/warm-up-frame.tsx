/** The sea without its land: stands under the drawing, so the globe is there from the start. */
export const Ball = () => <span aria-hidden className="absolute inset-[3.8%] rounded-full bg-[radial-gradient(circle_at_32%_28%,var(--sea-1),var(--sea-2)_55%,var(--sea-3))]" />;

/** Holds the place of the globe and its answers until they are there, so that nothing jumps. */
export function WarmUpFrame() {
  return (
    <>
      <div aria-hidden className="home-globe relative mx-auto aspect-square w-full"><Ball /></div>
      <div aria-hidden className="home-quiz min-w-0">
        <div className="mb-2.5 min-h-8" />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">{[0, 1, 2, 3].map((index) => <span key={index} className="min-h-12 rounded-2xl bg-white/15" />)}</div>
        <div className="mt-2.5 min-h-5" />
      </div>
    </>
  );
}
