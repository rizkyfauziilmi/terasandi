"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type UserAvatarProps = {
  name: string;
  image: string | null;
  initials: string;
  size?: "default" | "sm" | "lg";
  className?: string;
};

export function UserAvatar({
  name,
  image,
  initials,
  size,
  className,
}: UserAvatarProps) {
  return (
    <Avatar size={size} className={className}>
      {image ? <AvatarImage src={image} alt={name} /> : null}
      <AvatarFallback>{initials}</AvatarFallback>
    </Avatar>
  );
}
