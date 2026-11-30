import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { HomeGeometry } from "./homeLayout";
import type { SubpageMotifId } from "./subpageMotif";

/**
 * MOTIV-ZIEL — der Kanal zwischen der aktiven Route und der EINEN
 * Partikelinstanz (`MotifHost`), die über dem Router hängt und keinen
 * Routenwechsel neu aufgebaut wird (Muster aus einem früheren Hub-Projekt, dort als
 * Lösung gegen wachsende WebGL-Kontextzahlen eingeführt).
 *
 * Die Seiten rendern kein Motiv, sie MELDEN nur, welche Form sie brauchen.
 */
export type MotifTarget =
  | {
      kind: "home";
      /** Misst das Layout für die Partikelzahl des Hosts; `null` = DOM noch nicht bereit. */
      measure: (count: number) => HomeGeometry | null;
      /** Dieselbe Messung in Scheiben (erster Aufbau, F-15). */
      measureSliced?: (count: number) => Promise<HomeGeometry | null>;
      /** Ändert sich bei jedem Anlass zur Neumessung (Resize, Schriftwechsel). */
      version: number;
      progressRef: { current: number };
      velocityRef: { current: number };
      /**
       * Meldet jede Fortschrittsänderung der EINEN Timeline — auch im
       * Scrub-Nachlauf, wenn kein Scroll-Event mehr kommt. Der Host leitet
       * daraus Medienwechsel-Deckkraft und Frameloop ab.
       */
      subscribeProgress: (listener: (p: number) => void) => () => void;
    }
  | {
      kind: "subpage";
      motifId: SubpageMotifId;
      slotRef: { current: HTMLElement | null };
      version: number;
    };

/**
 * Externer Store statt `useState` im Provider: unter dem Provider hängt der
 * komplette Seitenbaum, und jede Neumessung würde sonst die ganze Seite neu
 * rendern. Über `useSyncExternalStore` abonniert genau der Host.
 */
class MotifTargetStore {
  private value: MotifTarget | null = null;
  private listeners = new Set<() => void>();

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.value;

  publish = (next: MotifTarget | null) => {
    if (this.value === next) return;
    this.value = next;
    for (const listener of this.listeners) listener();
  };
}

const MotifTargetContext = createContext<MotifTargetStore | null>(null);

export function MotifTargetProvider({ children }: { children: ReactNode }) {
  const storeRef = useRef<MotifTargetStore | null>(null);
  if (!storeRef.current) storeRef.current = new MotifTargetStore();
  return (
    <MotifTargetContext.Provider value={storeRef.current}>{children}</MotifTargetContext.Provider>
  );
}

export function useMotifTarget(): MotifTarget | null {
  const store = useContext(MotifTargetContext);
  return useSyncExternalStore(
    store?.subscribe ?? (() => () => {}),
    store?.getSnapshot ?? (() => null),
    () => null
  );
}

/**
 * Meldet das Ziel der aktuellen Route an. `null` = tiefere Seite ohne
 * GPGPU-Motiv (reiner Crossfade). Bewusst KEIN Abmelden beim Unmount: React
 * baut erst den alten Baum ab, dann den neuen auf — ein `null` dazwischen
 * liesse die Formation kurz zerfallen, also genau der harte Schnitt, den das
 * Storyboard für den Seitenwechsel ausschliesst.
 */
export function usePublishMotifTarget(target: MotifTarget | null) {
  const store = useContext(MotifTargetContext);
  useEffect(() => {
    store?.publish(target);
  }, [store, target]);
}
