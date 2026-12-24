import { Facebook, Gamepad2, Github, Globe, Instagram, Linkedin, Mail, MessageCircle, Phone, type LucideIcon } from 'lucide-react';
import type { ContactKind } from '../../../shared/p1';

/** Two-word labels under the round contact buttons. */
export const CONTACT_SHORT: Record<ContactKind, string> = {
  KKU_EMAIL: 'อีเมล KKU',
  PERSONAL_EMAIL: 'อีเมล',
  PHONE: 'โทร',
  LINE: 'LINE',
  INSTAGRAM: 'Instagram',
  FACEBOOK: 'Facebook',
  DISCORD: 'Discord',
  LINKEDIN: 'LinkedIn',
  GITHUB: 'GitHub',
  PORTFOLIO: 'เว็บไซต์',
};

export const CONTACT_ICON: Record<ContactKind, LucideIcon> = {
  KKU_EMAIL: Mail,
  PERSONAL_EMAIL: Mail,
  PHONE: Phone,
  LINE: MessageCircle,
  INSTAGRAM: Instagram,
  FACEBOOK: Facebook,
  DISCORD: Gamepad2,
  LINKEDIN: Linkedin,
  GITHUB: Github,
  PORTFOLIO: Globe,
};
