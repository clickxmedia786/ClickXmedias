require("./stitch-config.js");

module.exports = {
  ...globalThis.tailwind.config,
  content: ["./*.html", "./*.js"],
  plugins: [
    require("@tailwindcss/forms"),
    require("@tailwindcss/container-queries")
  ]
};
