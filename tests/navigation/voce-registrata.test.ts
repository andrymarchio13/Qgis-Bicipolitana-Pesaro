/** Test della riproduzione: coda, interruzione e passaggio alla voce di riserva. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const INDICE = {
  frasi: {
    "ricalcolo il percorso": ["", "uno"],
    "sei fuori percorso": ["", "due"],
    "svolta a destra": ["", "tre"],
    "svolta a destra su via roma": ["", "quattro"],
  },
};

interface Suono {
  id: string;
  at: number;
  stopped: boolean;
}

let suoni: Suono[] = [];
let lette: string[] = [];

class FintoAudio {
  state = "running";
  currentTime = 10;
  destination = {};
  resume = async (): Promise<void> => {
    this.state = "running";
  };
  suspend = async (): Promise<void> => {
    this.state = "suspended";
  };
  decodeAudioData = async (data: ArrayBuffer): Promise<unknown> => ({
    duration: 2,
    id: new TextDecoder().decode(data),
  });
  createBufferSource(): unknown {
    const suono: Suono = { id: "", at: 0, stopped: false };
    return {
      set buffer(value: { id: string }) {
        suono.id = value.id;
      },
      connect: () => undefined,
      start: (at: number) => {
        suoni = [...suoni, Object.assign(suono, { at })];
      },
      stop: () => Object.assign(suono, { stopped: true }),
    };
  }
}

const attesa = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 20));

const rete = vi.fn(async (url: string) => {
  if (url.endsWith("indice.json")) return new Response(JSON.stringify(INDICE));
  return new Response(/(\w+)\.mp3$/.exec(url)?.[1] ?? "");
});

async function voce() {
  const modulo = await import("../../src/services/voice");
  modulo.unlockSpeech();
  lette = []; // lo sblocco pronuncia una frase vuota
  return new modulo.NavigationVoice();
}

beforeEach(() => {
  vi.resetModules();
  suoni = [];
  lette = [];
  rete.mockClear();
  vi.stubGlobal("fetch", rete);
  vi.stubGlobal("AudioContext", FintoAudio);
  vi.stubGlobal(
    "SpeechSynthesisUtterance",
    class {
      constructor(readonly text: string) {}
    },
  );
  vi.stubGlobal("window", {
    AudioContext: FintoAudio,
    speechSynthesis: {
      getVoices: () => [],
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      cancel: () => undefined,
      resume: () => undefined,
      speak: ({ text }: { text: string }) => {
        lette = [...lette, text];
      },
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("voce registrata", () => {
  it("mette in fila due frasi senza accavallarle", async () => {
    const guida = await voce();
    guida.speak("Ricalcolo il percorso.");
    guida.speak("Sei fuori percorso.", { interrupt: false });
    await attesa();
    expect(suoni.map((s) => s.id)).toEqual(["uno", "due"]);
    expect(suoni[1].at).toBeGreaterThanOrEqual(suoni[0].at + 2);
    expect(lette).toEqual([]);
  });

  it("interrompe la frase in corso quando ne arriva una urgente", async () => {
    const guida = await voce();
    guida.speak("Ricalcolo il percorso.");
    await attesa();
    guida.speak("Sei fuori percorso.");
    await attesa();
    expect(suoni.map((s) => s.stopped)).toEqual([true, false]);
  });

  it("non pronuncia una frase superata mentre si scaricava", async () => {
    const guida = await voce();
    guida.speak("Ricalcolo il percorso.");
    guida.speak("Sei fuori percorso.");
    await attesa();
    expect(suoni.map((s) => s.id)).toEqual(["due"]);
    expect(lette).toEqual([]);
  });

  it("tace del tutto dopo l’uscita dalla navigazione", async () => {
    const guida = await voce();
    guida.speak("Ricalcolo il percorso.");
    guida.dispose();
    await attesa();
    expect(suoni).toEqual([]);
    expect(lette).toEqual([]);
  });

  it("riprende a parlare in una seconda navigazione", async () => {
    (await voce()).dispose();
    const seconda = await voce();
    seconda.speak("Ricalcolo il percorso.");
    await attesa();
    expect(suoni.map((s) => s.id)).toEqual(["uno"]);
  });

  it("affida al dispositivo una frase non registrata", async () => {
    const guida = await voce();
    guida.speak("Svolta su Via Inventata.");
    await attesa();
    expect(suoni).toEqual([]);
    expect(lette).toEqual(["Svolta su Via Inventata."]);
  });

  it("affida al dispositivo la frase se la rete manca", async () => {
    rete.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const guida = await voce();
    guida.speak("Ricalcolo il percorso.");
    await attesa();
    expect(lette).toEqual(["Ricalcolo il percorso."]);
  });

  it("se manca solo il nome della via dice la manovra, senza cambiare voce", async () => {
    rete.mockImplementationOnce(
      async () => new Response(JSON.stringify(INDICE)),
    );
    rete.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const guida = await voce();
    guida.speak("Svolta a destra su Via Roma.");
    await attesa();
    expect(suoni.map((s) => s.id)).toEqual(["tre"]);
    expect(lette).toEqual([]);
  });

  it("su un telefono lento aspetta la registrazione già scaricata, senza cambiare voce", async () => {
    vi.useFakeTimers();
    const LENTEZZA_MS = 5000;
    vi.stubGlobal(
      "AudioContext",
      class extends FintoAudio {
        override decodeAudioData = async (
          data: ArrayBuffer,
        ): Promise<unknown> => {
          await new Promise((resolve) => setTimeout(resolve, LENTEZZA_MS));
          return { duration: 2, id: new TextDecoder().decode(data) };
        };
      },
    );
    const guida = await voce();
    guida.speak("Ricalcolo il percorso.");
    await vi.advanceTimersByTimeAsync(LENTEZZA_MS + 100);
    expect(suoni.map((s) => s.id)).toEqual(["uno"]);
    expect(lette).toEqual([]);
  });

  it("se la rete non risponde non resta muta: parla il dispositivo", async () => {
    vi.useFakeTimers();
    rete.mockImplementationOnce(() => new Promise<Response>(() => undefined));
    const guida = await voce();
    guida.speak("Ricalcolo il percorso.");
    await vi.advanceTimersByTimeAsync(4000);
    expect(suoni).toEqual([]);
    expect(lette).toEqual(["Ricalcolo il percorso."]);
  });

  it("con il risparmio dati scarica solo a guida avviata", async () => {
    const { preloadPhrases } = await import("../../src/services/recordedVoice");
    vi.stubGlobal("navigator", { connection: { saveData: true } });
    await preloadPhrases(["Ricalcolo il percorso."]);
    expect(rete).not.toHaveBeenCalled();
    await preloadPhrases(["Ricalcolo il percorso."], true);
    expect(rete).toHaveBeenCalledTimes(2);
  });
});
