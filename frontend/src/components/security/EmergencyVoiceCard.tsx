import { useState } from "react";
import { ShieldAlert, Volume2 } from "lucide-react";

const EMERGENCY_PHRASES = [
  {
    en: "I need help, please call the police (112)!",
    te: "???? ????? ??????, ?????? ????????? (112) ???? ??????!",
    teRom: "Naaku sahaayam kaavaali, dayachesi police-ulaku 112 phone cheyandi!",
    hi: "???? ??? ?????, ????? ????? (112) ?? ??? ????!",
    hiRom: "Mujhe madad chahiye, kripya police (112) ko phone karein!",
  },
  {
    en: "Take me to the nearest hospital immediately.",
    te: "????? ?????? ????????? ?????????? ????????????.",
    teRom: "Nannu ventane daggaraloni aasupatriki teesukellandi.",
    hi: "???? ????? ??? ?? ??????? ?? ?????",
    hiRom: "Mujhe turant paas ke aspatal le chalein.",
  },
  {
    en: "Stop the vehicle right here!",
    te: "????????? ?????? ?????? ?????!",
    teRom: "Vaahanaanni ikkade ventane aapandi!",
    hi: "????? ???? ????? ?????!",
    hiRom: "Gaadi yahin turant rokein!",
  },
  {
    en: "I am sharing my live GPS location with my family.",
    te: "???? ?? ???? ??????? ?? ??????????? ????????????.",
    teRom: "Nenu naa live location maa kutumbaaniki pamputhunnaanu.",
    hi: "??? ???? ???? ?????? ???? ?????? ?? ??? ???? ?? ??? ????",
    hiRom: "Main apni live location apne parivaar ke saath share kar raha hoon.",
  },
];

export function EmergencyVoiceCard() {
  const [speakingIdx, setSpeakingIdx] = useState<string | null>(null);

  const speakLoud = (text: string, lang: "te-IN" | "hi-IN", key: string) => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.volume = 1.0;
    u.rate = 0.92;
    u.onend = () => setSpeakingIdx(null);
    u.onerror = () => setSpeakingIdx(null);
    setSpeakingIdx(key);
    window.speechSynthesis.speak(u);
  };

  return (
    <section className="mb-5 rounded-3xl border border-red-500/25 bg-[#f5f5f7] p-5 text-slate-900 shadow-sm dark:border-red-500/30 dark:bg-[#1c1c1e] dark:text-white">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 place-items-center rounded-2xl bg-red-600 text-white">
          <ShieldAlert className="h-4 w-4" />
        </span>
        <div>
          <h3 className="text-sm font-extrabold">Locate U Kavach - Emergency Voice Phrases</h3>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            One-tap loud Telugu &amp; Hindi audio for urgent roadside or safety situations
          </p>
        </div>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        {EMERGENCY_PHRASES.map((p, i) => (
          <div
            key={i}
            className="rounded-2xl border border-black/10 bg-white p-3.5 dark:border-white/10 dark:bg-[#2c2c2e]"
          >
            <div className="text-xs font-extrabold">{p.en}</div>
            <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">{p.te}</div>
            <div className="text-[11px] italic text-slate-500 dark:text-slate-400">{p.teRom}</div>
            <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">{p.hi}</div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => speakLoud(p.te, "te-IN", `te-${i}`)}
                className="inline-flex items-center gap-1 rounded-xl bg-red-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-red-700 active:scale-95"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {speakingIdx === `te-${i}` ? "Speaking..." : "Speak Telugu"}
              </button>
              <button
                type="button"
                onClick={() => speakLoud(p.hi, "hi-IN", `hi-${i}`)}
                className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 active:scale-95"
              >
                <Volume2 className="h-3.5 w-3.5" />
                {speakingIdx === `hi-${i}` ? "Speaking..." : "Speak Hindi"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
