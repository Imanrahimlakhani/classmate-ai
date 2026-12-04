/** Webpack + Tailwind v4 — required because `next dev --webpack` ignores @tailwindcss/turbopack. */
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
