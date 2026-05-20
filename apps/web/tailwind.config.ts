import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

const config: Config = {
  darkMode: ["class"],
  content: [
    "./src/app/**/*.{ts,tsx}",
    "./src/components/**/*.{ts,tsx}",
    "./src/lib/**/*.{ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))"
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))"
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))"
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))"
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))"
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))"
        }
      },
      fontFamily: {
        sans: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "JetBrains Mono", "monospace"]
      },
      boxShadow: {
        glow: "0 0 40px rgba(44, 255, 196, 0.14)",
        panel: "0 18px 70px rgba(0, 0, 0, 0.45)"
      },
      backgroundImage: {
        "scan-grid":
          "linear-gradient(rgba(44,255,196,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(44,255,196,0.08) 1px, transparent 1px)",
        "radial-signal":
          "radial-gradient(circle at 20% 20%, rgba(44,255,196,0.18), transparent 28%), radial-gradient(circle at 80% 10%, rgba(255,94,98,0.12), transparent 25%), radial-gradient(circle at 50% 100%, rgba(130,255,177,0.10), transparent 30%)"
      }
    }
  },
  plugins: [animate]
};

export default config;
