export default function CustomerMenuLoading() {
  return (
    <div className="min-h-screen bg-[#faf7f2] pb-24">
      <div className="border-b border-[#e8ded1] bg-[#faf7f2]/95 px-4 py-3">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 animate-pulse rounded-xl bg-[#e8ded1]" />
            <div className="space-y-1.5">
              <div className="h-4 w-36 animate-pulse rounded bg-[#e8ded1]" />
              <div className="h-3 w-24 animate-pulse rounded bg-[#e8ded1]/80" />
            </div>
          </div>
          <div className="flex gap-2">
            <div className="h-10 w-16 animate-pulse rounded-full bg-[#e8ded1]" />
            <div className="h-10 w-10 animate-pulse rounded-full bg-[#e8ded1]" />
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        <div className="h-36 animate-pulse rounded-2xl border border-[#e8ded1] bg-white p-4" />
        <div className="mt-4 flex gap-2 overflow-hidden">
          <div className="h-9 w-24 animate-pulse rounded-full bg-[#e8ded1]" />
          <div className="h-9 w-24 animate-pulse rounded-full bg-[#e8ded1]" />
          <div className="h-9 w-24 animate-pulse rounded-full bg-[#e8ded1]" />
        </div>
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="overflow-hidden rounded-2xl border border-[#e8ded1] bg-white"
            >
              <div className="aspect-[4/3] w-full animate-pulse bg-[#f3ece1]" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#e8ded1]" />
                <div className="h-3 w-full animate-pulse rounded bg-[#e8ded1]/70" />
                <div className="mt-3 flex justify-between">
                  <div className="h-5 w-16 animate-pulse rounded bg-[#e8ded1]" />
                  <div className="h-9 w-24 animate-pulse rounded-xl bg-[#e8ded1]" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
