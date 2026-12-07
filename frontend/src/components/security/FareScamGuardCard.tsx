import { useState } from "react";
import { ShieldAlert, IndianRupee, CheckCircle2 } from "lucide-react";

const CITY_TIPS: Record<string, string[]> = {
  "General India": [
    "Match the vehicle number plate before boarding and never share your ride OTP until seated.",
    "For autos without a meter, agree on the total fare upfront or compare against Uber/Ola/Rapido.",
    "Ignore drivers claiming your hotel or temple is 'closed today' - verify on Locate U first.",
    "Night surcharge (11 PM - 5 AM) is normally 25% to 50% extra, never 3x the daytime fare.",
  ],
  "Kakinada / Vijayawada / Vizag": [
    "Shared autos on main roads cost Rs. 15-30; private autos usually run Rs. 15-20/km.",
    "At railway stations, walk 50m outside the main gate for fairer Rapido/Ola pickup rates.",
  ],
  "Hyderabad / Bengaluru / Chennai": [
    "Use prepaid airport/station counters or official app pickup zones to avoid touts.",
    "Check toll charges inside the app before paying any extra cash to the driver.",
  ],
  "Delhi / Jaipur / Goa": [
    "In Goa, check GoaMiles alongside local taxi quotes to benchmark fair airport fares.",
    "Avoid unsolicited 'tourist information' offices near stations - use official 1363 helpline.",
  ],
};

export function FareScamGuardCard() {
  const [km, setKm] = useState(5);
  const [city, setCity] = useState("General India");

  const bikeMin = Math.round(20 + km * 7);
  const bikeMax = Math.round(30 + km * 12);
  const autoMin = Math.round(30 + km * 15);
  const autoMax = Math.round(45 + km * 22);
  const cabMin = Math.round(60 + km * 16);
  const cabMax = Math.round(90 + km * 24);

  return (
    <section className="my-5 rounded-3xl border border-black/10 bg-[#f5f5f7] p-5 text-slate-900 shadow-sm dark:border-white/10 dark:bg-[#1c1c1e] dark:text-white">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-2xl bg-amber-500 text-white">
            <ShieldAlert className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold">Locate U Kavach - Fare &amp; Scam Guard</h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Benchmark fair India ride prices per km &amp; spot overcharging before booking
            </p>
          </div>
        </div>

        <select
          value={city}
          onChange={(e) => setCity(e.target.value)}
          className="rounded-xl border border-black/15 bg-white px-3 py-1.5 text-xs font-semibold dark:border-white/15 dark:bg-[#2c2c2e]"
        >
          {Object.keys(CITY_TIPS).map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="text-xs font-bold">Trip Distance: {km} km</label>
        <input
          type="range"
          min={1}
          max={40}
          value={km}
          onChange={(e) => setKm(Number(e.target.value))}
          className="flex-1 min-w-[160px] accent-amber-500"
        />
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-3 text-xs">
        <div className="rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="text-slate-600 dark:text-slate-400">Bike Taxi (Rapido/Uber Moto)</div>
          <div className="mt-1 flex items-center gap-1 text-base font-black text-emerald-700 dark:text-emerald-400">
            <IndianRupee className="h-4 w-4" /> {bikeMin} - {bikeMax}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Est. Rs. 7-12/km</div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="text-slate-600 dark:text-slate-400">Auto-Rickshaw</div>
          <div className="mt-1 flex items-center gap-1 text-base font-black text-amber-700 dark:text-amber-400">
            <IndianRupee className="h-4 w-4" /> {autoMin} - {autoMax}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Est. Rs. 15-22/km + base</div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-[#2c2c2e]">
          <div className="text-slate-600 dark:text-slate-400">AC Cab (Ola/Uber Mini)</div>
          <div className="mt-1 flex items-center gap-1 text-base font-black text-sky-700 dark:text-sky-400">
            <IndianRupee className="h-4 w-4" /> {cabMin} - {cabMax}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Est. Rs. 16-24/km + base</div>
        </div>
      </div>

      <ul className="mt-3 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
        {CITY_TIPS[city].map((tip, i) => (
          <li key={i} className="flex items-start gap-1.5">
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{tip}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
