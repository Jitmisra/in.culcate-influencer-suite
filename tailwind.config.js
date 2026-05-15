/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/client/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Brand palette — from Inculcate Kids brand guidelines
        ink: {
          DEFAULT: "#232045",
          50: "#EFEEF5",
          100: "#D7D4E4",
          200: "#A8A2C2",
          300: "#7970A0",
          400: "#4D4275",
          500: "#232045",
          600: "#1C1A38",
          700: "#15132A",
          800: "#0E0D1C",
          900: "#07060E",
        },
        cream: {
          DEFAULT: "#F7EAC2",
          50: "#FEFCF6",
          100: "#FBF5E2",
          200: "#F7EAC2",
          300: "#EFD893",
          400: "#E5C56A",
          500: "#D9AE3F",
        },
        marigold: {
          DEFAULT: "#FB7539",
          light: "#FF9866",
          dark: "#D55620",
        },
        sun: {
          DEFAULT: "#FFB517",
          light: "#FFCF66",
          dark: "#D69100",
        },
        leaf: {
          DEFAULT: "#D4DF2A",
          light: "#E3EA66",
          dark: "#A8B11C",
        },
        sky: {
          DEFAULT: "#26AEF5",
          light: "#71CBF8",
          dark: "#0F8AC9",
        },
        lotus: {
          DEFAULT: "#BB5CFF",
          light: "#D08EFF",
          dark: "#9434E0",
        },
      },
      fontFamily: {
        // Headings & display — Fredoka One (rounded, warm, kid-friendly)
        display: [
          "'Fredoka One'",
          "'Fredoka'",
          "system-ui",
          "sans-serif",
        ],
        // Body — Plus Jakarta Sans (clean, modern)
        sans: [
          "'Plus Jakarta Sans'",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "sans-serif",
        ],
      },
      backgroundImage: {
        "brand-gradient":
          "linear-gradient(135deg, #FB7539 0%, #FFB517 25%, #D4DF2A 50%, #26AEF5 75%, #BB5CFF 100%)",
        "brand-soft":
          "linear-gradient(135deg, rgba(251,117,57,0.08) 0%, rgba(255,181,23,0.08) 25%, rgba(212,223,42,0.08) 50%, rgba(38,174,245,0.08) 75%, rgba(187,92,255,0.08) 100%)",
        "ink-gradient":
          "linear-gradient(135deg, #232045 0%, #15132A 100%)",
        "petal-pattern":
          "radial-gradient(circle at 20% 20%, rgba(251,117,57,0.06), transparent 40%), radial-gradient(circle at 80% 30%, rgba(187,92,255,0.06), transparent 40%), radial-gradient(circle at 50% 80%, rgba(38,174,245,0.06), transparent 40%)",
      },
      boxShadow: {
        soft: "0 8px 24px rgba(35, 32, 69, 0.08)",
        card: "0 4px 16px rgba(35, 32, 69, 0.06)",
        glow: "0 0 0 4px rgba(187, 92, 255, 0.15)",
      },
      borderRadius: {
        xl: "14px",
        "2xl": "20px",
        "3xl": "28px",
      },
      keyframes: {
        "fade-in": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-in": "fade-in 0.25s ease-out",
        shimmer: "shimmer 2s linear infinite",
      },
    },
  },
  plugins: [],
};
