#!/usr/bin/env python3
"""
生成 XiGames 《一夜终极狼人杀》静态中文语音法官音频包。

运行方式（在仓库根目录执行）：
  uv run --with edge-tts python3 scripts/generate-voice-pack.py
"""

import asyncio
import shutil
import subprocess
import tempfile
from pathlib import Path

import edge_tts

VOICE = "zh-CN-YunjianNeural"
RATE = "-4%"
PITCH = "-4Hz"

ROOT_DIR = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT_DIR / "apps" / "web" / "public" / "audio" / "onuw"

CLIPS: dict[str, str] = {
    "test-voice": "语音法官已就绪，天黑请闭眼",
    "night-start": "天黑请闭眼，夜幕降临，请各位玩家闭上眼睛",
    "night-close": "时间到，请闭眼",
    "wake-werewolf": "狼人请睁眼，确认你的同伴。独狼可查看一张中央底牌",
    "wake-minion": "爪牙请睁眼，查看场上的狼人身份",
    "wake-mason": "守夜人请睁眼，确认另一位守夜人",
    "wake-seer": "预言家请睁眼，查验一名玩家，或两张中央底牌",
    "wake-robber": "强盗请睁眼，选择一名玩家交换并查看新底牌",
    "wake-troublemaker": "捣蛋鬼请睁眼，秘密互换另外两名玩家的底牌",
    "wake-drunk": "酒鬼请睁眼，将你的底牌与一张中央底牌互换",
    "wake-insomniac": "失眠者请睁眼，查看你当前的最终身份",
    "day-break": "天亮了，请所有玩家睁开眼睛，开始自由讨论",
    "voting-start": "讨论结束，请所有玩家立即投票",
    "reveal-result": "投票结束，真相即将揭晓",
}


async def generate_one(name: str, text: str, tmp_dir: Path, has_ffmpeg: bool) -> Path:
    raw_mp3 = tmp_dir / f"{name}.raw.mp3"
    target_mp3 = OUT_DIR / f"{name}.mp3"

    communicate = edge_tts.Communicate(text=text, voice=VOICE, rate=RATE, pitch=PITCH)
    await communicate.save(str(raw_mp3))

    if has_ffmpeg:
        # 转为 24kHz 单声道 48kbps MP3 并做响度归一化，体积更小且全端音量一致
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(raw_mp3),
                "-ac",
                "1",
                "-ar",
                "24000",
                "-b:a",
                "48k",
                "-af",
                "loudnorm=I=-16:TP=-1.5:LRA=11",
                str(target_mp3),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    else:
        shutil.copy2(raw_mp3, target_mp3)

    return target_mp3


async def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    has_ffmpeg = shutil.which("ffmpeg") is not None
    print(f"Voice: {VOICE} | ffmpeg normalize: {has_ffmpeg} | output: {OUT_DIR}")

    total_bytes = 0
    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        for name, text in CLIPS.items():
            out_path = await generate_one(name, text, tmp_dir, has_ffmpeg)
            size = out_path.stat().st_size
            total_bytes += size
            print(f"  [ok] {name}.mp3 ({size / 1024:.1f} KB) - {text}")

    print(f"Done! {len(CLIPS)} clips generated, total {total_bytes / 1024:.1f} KB")


if __name__ == "__main__":
    asyncio.run(main())
