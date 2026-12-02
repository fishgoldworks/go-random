'use strict';
const { minify_sync } = require('terser');
// Preserve observable function/property names and getter/proxy effects. Disable
// typeof/comparison rewrites because browser document.all is an exotic value.
exports.minify = function (source, filename, banner = '', sourceMap) {
  const output = minify_sync(
    { [filename]: source },
    {
      ecma: 2015,
      compress: { pure_getters: false, comparisons: false, typeofs: false },
      mangle: { properties: false },
      keep_fnames: true,
      keep_classnames: true,
      format: { comments: false, preamble: banner.trimEnd() },
      sourceMap: { filename: filename.replace(/\.js$/, '.min.js'), includeSources: true, content: sourceMap }
    }
  );
  return { readable: source, code: output.code + '\n', map: JSON.parse(output.map) };
};
