interface SceneProps {
  code: number;
  isDay: boolean;
  localHour: number;
}

export function LiveWeatherScene({ code, isDay, localHour }: SceneProps) {
  const isStorm = code >= 95;
  const isRain = code >= 51 && code < 95;
  const isCloudy = code >= 2 && code <= 48;
  const isSunset = isDay && (localHour <= 6 || localHour >= 17);

  let skyGradient = "linear-gradient(180deg, #2794ff 0%, #63c1ff 52%, #9ee3ff 100%)";
  let waterGradient = "linear-gradient(180deg, #1ca3ec 0%, #1582c4 100%)";
  let hillFar = "#359f75";
  let hillNear = "#2b8a64";

  if (!isDay) {
    skyGradient = "linear-gradient(180deg, #070d1f 0%, #111e3d 55%, #1d325c 100%)";
    waterGradient = "linear-gradient(180deg, #0d1d3a 0%, #091326 100%)";
    hillFar = "#102826";
    hillNear = "#0b1e1c";
  } else if (isStorm) {
    skyGradient = "linear-gradient(180deg, #1b2434 0%, #2d3a4f 55%, #465770 100%)";
    waterGradient = "linear-gradient(180deg, #253447 0%, #1a2636 100%)";
    hillFar = "#243d39";
    hillNear = "#1b302c";
  } else if (isRain) {
    skyGradient = "linear-gradient(180deg, #2b4460 0%, #4b6b8a 55%, #7395b3 100%)";
    waterGradient = "linear-gradient(180deg, #355873 0%, #264259 100%)";
    hillFar = "#2d594e";
    hillNear = "#23473e";
  } else if (isSunset) {
    skyGradient = "linear-gradient(180deg, #2d3a8c 0%, #c85a6a 48%, #f79d5c 100%)";
    waterGradient = "linear-gradient(180deg, #b85b52 0%, #6b3b5b 100%)";
    hillFar = "#3a4a42";
    hillNear = "#25332d";
  } else if (isCloudy) {
    skyGradient = "linear-gradient(180deg, #4b8ec8 0%, #7eb4de 55%, #b4d5ec 100%)";
    waterGradient = "linear-gradient(180deg, #4084b5 0%, #2e6791 100%)";
    hillFar = "#3c8c6e";
    hillNear = "#2e7359";
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden" style={{ background: skyGradient }}>
      {/* Glowing Sun with Rotating Rays (Day / Sunset) */}
      {isDay && !isStorm && !isRain && (
        <div
          className="absolute right-[18%] top-[14%] h-40 w-40 -translate-y-1/4"
          style={{ opacity: isCloudy ? 0.55 : 0.95 }}
        >
          <div
            className="absolute inset-0 rounded-full weather-spin-slow"
            style={{
              background:
                "repeating-conic-gradient(from 0deg, rgba(255,255,255,0.22) 0deg 10deg, transparent 10deg 24deg)",
              filter: "blur(3px)",
            }}
          />
          <div
            className="absolute inset-6 rounded-full"
            style={{
              background: isSunset
                ? "radial-gradient(circle, #fff3c4 0%, #ffb347 50%, rgba(255,140,66,0) 75%)"
                : "radial-gradient(circle, #ffffff 0%, #fff6cc 45%, rgba(255,255,255,0) 75%)",
            }}
          />
        </div>
      )}

      {/* Moon + Twinkling Stars (Night) */}
      {!isDay && (
        <>
          <div
            className="absolute right-[16%] top-[16%] h-14 w-14 rounded-full"
            style={{
              background: "radial-gradient(circle, #fffef0 0%, #dce8ff 65%, rgba(220,232,255,0) 100%)",
              boxShadow: "0 0 36px rgba(210,230,255,0.55)",
            }}
          />
          <div
            className="absolute inset-0 weather-twinkle"
            style={{
              backgroundImage:
                "radial-gradient(1.5px 1.5px at 14% 20%, #fff, transparent), radial-gradient(1.2px 1.2px at 32% 38%, #fff, transparent), radial-gradient(1.6px 1.6px at 52% 15%, #fff, transparent), radial-gradient(1.2px 1.2px at 68% 30%, #fff, transparent), radial-gradient(1.5px 1.5px at 86% 22%, #fff, transparent), radial-gradient(1px 1px at 42% 52%, #fff, transparent)",
            }}
          />
        </>
      )}

      {/* Drifting Layered Clouds */}
      <svg
        viewBox="0 0 800 180"
        preserveAspectRatio="none"
        className="absolute left-0 top-2 h-32 w-[130%] opacity-45 weather-float"
      >
        <g fill={isStorm ? "#1e293b" : "#ffffff"}>
          <ellipse cx="140" cy="70" rx="90" ry="28" opacity="0.7" />
          <ellipse cx="190" cy="58" rx="65" ry="26" opacity="0.85" />
          <ellipse cx="470" cy="60" rx="110" ry="30" opacity="0.6" />
          <ellipse cx="530" cy="50" rx="75" ry="24" opacity="0.75" />
          <ellipse cx="700" cy="80" rx="85" ry="24" opacity="0.55" />
        </g>
      </svg>

      {/* Animated Rain Streaks */}
      {(isRain || isStorm) && (
        <div
          className="absolute -inset-y-12 inset-x-0 opacity-35 weather-rain"
          style={{
            backgroundImage:
              "repeating-linear-gradient(108deg, transparent 0px, transparent 18px, rgba(255,255,255,0.75) 19px, transparent 20px)",
          }}
        />
      )}

      {/* Coastal Water Horizon Shimmer */}
      <div
        className="absolute bottom-[16%] left-0 right-0 h-[24%] opacity-85"
        style={{ background: waterGradient }}
      >
        <div
          className="h-full w-full opacity-30 weather-shimmer"
          style={{
            backgroundImage:
              "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.65) 50%, transparent 100%)",
            backgroundSize: "200% 100%",
          }}
        />
      </div>

      {/* Rolling Green / Night Scenic Hills */}
      <svg
        viewBox="0 0 1200 220"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 right-0 h-[32%] w-full"
      >
        <path d="M0,120 Q280,45 620,105 T1200,85 L1200,220 L0,220 Z" fill={hillFar} opacity="0.88" />
        <path d="M0,145 Q360,95 760,140 T1200,120 L1200,220 L0,220 Z" fill={hillNear} />
      </svg>

      {/* Subtle readability veil so white weather typography stays crisp */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/35 via-black/10 to-black/15" />
    </div>
  );
}
