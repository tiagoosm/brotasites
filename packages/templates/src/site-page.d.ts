// The "@site-page" alias points at the 1.1 or the 1.2 page, depending on the config being built.
declare module "@site-page" {
  const Page: (props: { config: unknown }) => unknown;
  export default Page;
}

// "@site-subpage": the 1.3 subpage (src/v13/SubPage.astro), or a stub for other versions.
declare module "@site-subpage" {
  const SubPage: (props: { config: unknown; page: string }) => unknown;
  export default SubPage;
}
