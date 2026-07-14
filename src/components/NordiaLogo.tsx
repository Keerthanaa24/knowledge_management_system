interface NordiaLogoProps {
    className?: string;
    src: string;
    alt?: string;
}

export function NordiaLogo({ className, src, alt = "Nordia Logo" }: NordiaLogoProps) {
    return (
        <div className={`flex items-center justify-center overflow-hidden ${className}`}>
            <img
                src={src}
                alt={alt}
                className="h-full w-auto object-contain"
                style={{ mixBlendMode: "multiply", filter: "brightness(1.2) drop-shadow(0 0 12px rgba(20, 200, 200, 0.4))" }}
            />
        </div>
    );
}