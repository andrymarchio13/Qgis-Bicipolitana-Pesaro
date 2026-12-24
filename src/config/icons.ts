/**
 * Icone dell'interfaccia: un solo disegno, un solo spessore, ovunque.
 *
 * Vengono da Lucide come elenco di forme (`[tag, attributi]`). Lo stesso
 * elenco serve ai componenti React e alla mappa geografica, che non sa
 * disegnare SVG e riceve le icone tracciate su un canvas.
 */
import {
  ArrowDownUp, ArrowLeft, ArrowRight, ArrowUp, ArrowUpLeft, ArrowUpRight, Armchair, Ban, Bike,
  Binoculars, Check, ChevronDown, ChevronRight, CircleParking, CircleQuestionMark, Clock, Cloud,
  CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Construction,
  CornerUpLeft, CornerUpRight, Droplet, DropletOff, Eye, Fence, Flag, FolderOpen, Footprints, House,
  Info, KeyRound, Layers, Leaf, Link, List, LocateFixed, Map as MapShape, MapPin, Maximize, Minus,
  Moon, Navigation, OctagonX, Pin, Plus, Printer, RefreshCw, Repeat, Route as RouteShape, Ruler,
  Satellite, Save, Search, Shield, Shuffle, Signpost, Snowflake, Star, Store, Sun, Sunset,
  Thermometer, Train, Trash2, Trees, TriangleAlert, Undo2, Upload, Download, Utensils, Volume2,
  VolumeX, Waves, Wind, Wrench, X, Zap, type IconNode,
} from 'lucide';

export type { IconNode };

export const ICONS = {
  'arrow-left': ArrowLeft, 'arrow-right': ArrowRight, 'arrow-up': ArrowUp,
  'arrow-up-left': ArrowUpLeft, 'arrow-up-right': ArrowUpRight, armchair: Armchair, ban: Ban,
  bike: Bike, binoculars: Binoculars, check: Check, 'chevron-down': ChevronDown,
  'chevron-right': ChevronRight, clock: Clock, cloud: Cloud, 'cloud-drizzle': CloudDrizzle,
  'cloud-fog': CloudFog, 'cloud-lightning': CloudLightning, 'cloud-moon': CloudMoon,
  'cloud-rain': CloudRain, 'cloud-snow': CloudSnow, 'cloud-sun': CloudSun,
  construction: Construction, 'corner-left': CornerUpLeft, 'corner-right': CornerUpRight,
  download: Download, droplet: Droplet, 'droplet-off': DropletOff, eye: Eye, fence: Fence,
  flag: Flag, folder: FolderOpen, footprints: Footprints, house: House, info: Info, key: KeyRound,
  layers: Layers, leaf: Leaf, link: Link, list: List, locate: LocateFixed, map: MapShape,
  maximize: Maximize, minus: Minus, moon: Moon, navigation: Navigation, 'octagon-x': OctagonX,
  parking: CircleParking, pin: Pin, place: MapPin, plus: Plus, printer: Printer,
  question: CircleQuestionMark, refresh: RefreshCw, repeat: Repeat, route: RouteShape,
  ruler: Ruler, satellite: Satellite, save: Save, search: Search, shield: Shield,
  shuffle: Shuffle, signpost: Signpost, snowflake: Snowflake, star: Star, store: Store, sun: Sun,
  sunset: Sunset, swap: ArrowDownUp, thermometer: Thermometer, train: Train, trash: Trash2,
  trees: Trees, uturn: Undo2, upload: Upload, utensils: Utensils, volume: Volume2,
  'volume-off': VolumeX, warning: TriangleAlert, waves: Waves, wind: Wind, wrench: Wrench,
  x: X, zap: Zap,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

export const isIconName = (name: string): name is IconName => Object.hasOwn(ICONS, name);

/**
 * Icona per un nome che arriva da fuori, per esempio da un itinerario salvato
 * con una versione precedente dell'app, dove al posto del nome c'era un'emoji.
 */
export const iconOr = (name: string | undefined, fallback: IconName): IconName =>
  name !== undefined && isIconName(name) ? name : fallback;
