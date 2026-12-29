import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { posterUrl } from "@/lib/fourFavs";
import { sliceStops, SLICE_STOPS } from "@/lib/posterSlice";
import type { Title } from "./diary";
import s from "./preview.module.css";

export function Barcode({ slices }: { slices: Title["slice"][] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    slices.forEach((slice, x) => sliceStops(slice).forEach((color, y) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 1, 1);
    }));
  }, [slices]);
  return <canvas ref={ref} className={s.barcode} width={slices.length} height={SLICE_STOPS} aria-hidden="true" />;
}

export function Poster({ film }: { film: Title }) {
  const [failed, setFailed] = useState(false);
  const url = posterUrl(film.poster);
  return (
    <span className={s.poster} aria-hidden="true">
      {url && !failed
        ? <Image src={url} alt="" width={342} height={513} onError={() => setFailed(true)} />
        : <Barcode slices={[film.slice]} />}
    </span>
  );
}
