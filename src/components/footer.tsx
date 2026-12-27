import { ArrowUpRight, Github } from "lucide-react";

export function Footer() {
  return (
    <footer className="site-footer no-print">
      <span>
        Made by <strong>Ishwar</strong>
      </span>
      <a
        href="https://github.com/ishwarsuthar18"
        target="_blank"
        rel="noopener noreferrer"
      >
        <Github size={15} aria-hidden="true" />
        @ishwarsuthar18
      </a>
      <a
        href="https://github.com/ishwarsuthar18/HIMS"
        target="_blank"
        rel="noopener noreferrer"
      >
        Source code <ArrowUpRight size={14} aria-hidden="true" />
      </a>
    </footer>
  );
}
