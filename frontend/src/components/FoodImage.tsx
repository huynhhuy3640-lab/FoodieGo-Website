import { useEffect, useState } from "react";
import { foodPhoto } from "../utils/images";

type FoodImageProps = {
  image: string;
  categoryId?: number;
  alt: string;
  className?: string;
  loading?: "eager" | "lazy";
};

export function FoodImage({ image, categoryId, alt, className, loading = "lazy" }: FoodImageProps) {
  const source = foodPhoto(image, categoryId);
  const fallback = /^https?:\/\//i.test(image) ? "🍽️" : image;
  const [failedSource, setFailedSource] = useState("");

  useEffect(() => setFailedSource(""), [source]);

  if (!source || failedSource === source) {
    return <span className={className} role="img" aria-label={alt}>{fallback}</span>;
  }

  return <img className={className} src={source} alt={alt} loading={loading} onError={() => setFailedSource(source)} />;
}
