import {
  BadgeCheck, BookOpen, Megaphone, Soup, FileSignature, Heart, Search, BarChart3, GraduationCap, Star, CreditCard, Euro, ListChecks, CalendarDays, ClipboardList, Coffee, Flag, Hand, Home, ScanLine, Settings, ShieldCheck, Sun, Trophy, Users, Utensils,
  type LucideIcon,
} from 'lucide-react'

const ICONE: Record<string, LucideIcon> = {
  home: Home, users: Users, clipboard: ClipboardList, flag: Flag, scan: ScanLine, utensils: Utensils,
  coffee: Coffee, trophy: Trophy, book: BookOpen, shield: ShieldCheck, settings: Settings,
  sun: Sun, calendar: CalendarDays, badge: BadgeCheck, hand: Hand, euro: Euro, card: CreditCard, list: ListChecks, megaphone: Megaphone, soup: Soup, signature: FileSignature, heart: Heart, search: Search, chart: BarChart3, graduation: GraduationCap, star: Star,
}

export function Icona({ nome, className }: { nome: string; className?: string }) {
  const C = ICONE[nome] ?? Home
  return <C className={className} aria-hidden="true" strokeWidth={1.9} />
}
