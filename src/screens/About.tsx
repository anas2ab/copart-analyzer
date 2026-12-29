export function About() {
  return (
    <>
      <h1 tabIndex={-1}>About this tool</h1>
      <p>
        It helps people in Ontario work out what an auction vehicle will really cost: the bid, the fees, the tax, towing and
        repairs. From that it gives the most you should bid. If nobody has
        checked the frame, that amount depends on a mechanic saying it is sound.
      </p>
      <p>
        Fees and repair costs are estimates. Each one is listed with its source and date with each result, under "Sources
        and dates". The tool reads the listing's text only, never its photos, so look through those yourself.
      </p>
      <p>The listing and everything you type stay in your browser.</p>
      <p>It is free, with no accounts, ads or paid links.</p>
      <h2>Credits</h2>
      <p>
        The look of these screens was cleaned up with <a href="https://github.com/heydamir/unslop">unslop</a> by Damir
        Sokolovsky (<a href="https://x.com/heydamir">@heydamir</a>), licensed under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.
      </p>
    </>
  );
}
