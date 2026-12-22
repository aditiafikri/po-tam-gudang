/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        tam: {
          black: "#12100E",
          obsidian: "#1B1714",
          espresso: "#2A211B",
          brown: {
            50: "#FAF6F2",
            100: "#F2E9DF",
            200: "#E4D0BC",
            300: "#D1B090",
            400: "#BC8C61",
            500: "#A66E3E",
            600: "#8B572E",
            700: "#6F4324",
            800: "#54331C",
            900: "#3C2414",
            950: "#24140A",
          },
          bronze: {
            light: "#D4A373",
            DEFAULT: "#B07D4F",
            dark: "#8C5E35",
          },
          cream: "#FBF9F6",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
