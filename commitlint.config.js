export default {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Bodies carry rule ids / assumption notes; long URLs and trailers are fine.
    'body-max-line-length': [1, 'always', 120],
  },
};
