from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response
import edge_tts

router = APIRouter(tags=["tts"])

VOICE_MAP = {
    "en-IN": "en-IN-NeerjaNeural",
    "hi-IN": "hi-IN-SwaraNeural",
    "te-IN": "te-IN-ShrutiNeural",
    "ta-IN": "ta-IN-PallaviNeural",
    "kn-IN": "kn-IN-SapnaNeural",
    "ml-IN": "ml-IN-SobhanaNeural",
}

_TTS_CACHE: dict[tuple[str, str, str], bytes] = {}


@router.get("/tts")
async def synthesize_speech(
    text: str = Query(..., min_length=1, max_length=1000),
    lang: str = Query("en-IN"),
    rate: str = Query("-15%"),
):
    voice = VOICE_MAP.get(lang, "en-IN-NeerjaNeural")
    safe_rate = rate if rate in ("-20%", "-15%", "-10%", "+0%", "0%", "+5%") else "-15%"
    cache_key = (voice, safe_rate, text.strip())
    if cache_key in _TTS_CACHE:
        return Response(
            content=_TTS_CACHE[cache_key],
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=86400"},
        )

    try:
        comm = edge_tts.Communicate(text.strip(), voice=voice, rate=safe_rate)
        chunks: list[bytes] = []
        async for chunk in comm.stream():
            if chunk["type"] == "audio":
                chunks.append(chunk["data"])
        audio_bytes = b"".join(chunks)
        if not audio_bytes:
            raise HTTPException(status_code=502, detail="Empty audio stream from TTS")
        if len(_TTS_CACHE) > 200:
            _TTS_CACHE.clear()
        _TTS_CACHE[cache_key] = audio_bytes
        return Response(
            content=audio_bytes,
            media_type="audio/mpeg",
            headers={"Cache-Control": "public, max-age=86400"},
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"TTS synthesis failed: {exc}") from exc
