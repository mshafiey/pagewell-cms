// `@pagewell/core/sandbox`: what a package with sample sites needs: the types, the placeholder ids and the
// rows a sample becomes (to test it). Loading one into a site is `startSandbox` in the main entry.
export {
  categoryRef,
  listRef,
  photoRef,
  type Sample,
  type SampleAuthor,
  type SampleBlock,
  type SampleBusiness,
  type SampleCategory,
  type SampleList,
  type SampleMenuItem,
  type SamplePage,
  type SamplePhoto,
  type SamplePost,
  type SampleSites,
  type SampleTag,
} from "../modules/sandbox/sample.js";
export { sampleRows } from "../modules/sandbox/sandbox.rows.js";
