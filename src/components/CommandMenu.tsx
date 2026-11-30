import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Command } from "cmdk";
import { UI } from "../content/ui";
import { PROFILE } from "../content/profile";
import { PROJECTS, categoryLine } from "../content/projects";
import { copyEmail } from "./Interactions";

/**
 * ⌘K / Ctrl K — every page and every project in two keystrokes.
 * cmdk brings focus trap, arrow-key navigation and filtering; the styling is ours.
 */
export function CommandMenu({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onOpenChange]);

  const go = (to: string) => {
    onOpenChange(false);
    navigate(to);
  };
  const external = (href: string) => {
    onOpenChange(false);
    window.open(href, "_blank", "noopener,noreferrer");
  };

  return (
    <Command.Dialog open={open} onOpenChange={onOpenChange} label={UI.command.title} overlayClassName="cmdk-overlay" contentClassName="cmdk">
      <Command.Input placeholder={UI.command.placeholder} />
      <Command.List>
        <Command.Empty>{UI.command.empty}</Command.Empty>
        <Command.Group heading={UI.command.pages}>
          {UI.nav.items.map((item) => (
            <Command.Item key={item.to} value={item.label} onSelect={() => go(item.to)}>
              {item.label}
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading={UI.command.projects}>
          {PROJECTS.map((p) => (
            <Command.Item key={p.slug} value={`${p.title} ${p.stack.join(" ")}`} onSelect={() => go(`/work/${p.slug}`)}>
              <span>{p.title}</span>
              <span className="meta">{categoryLine(p)}</span>
            </Command.Item>
          ))}
        </Command.Group>
        <Command.Group heading={UI.command.actions}>
          <Command.Item
            value={UI.command.copyEmail}
            onSelect={() => {
              onOpenChange(false);
              copyEmail();
            }}
          >
            {UI.command.copyEmail}
          </Command.Item>
          <Command.Item value={UI.command.openGithub} onSelect={() => external(PROFILE.links.github)}>
            {UI.command.openGithub}
          </Command.Item>
          <Command.Item value={UI.command.openLinkedin} onSelect={() => external(PROFILE.links.linkedin)}>
            {UI.command.openLinkedin}
          </Command.Item>
        </Command.Group>
      </Command.List>
    </Command.Dialog>
  );
}
