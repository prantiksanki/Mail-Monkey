import {
	ChevronLeftIcon,
	ChevronRightIcon,
	PencilIcon,
	PlusIcon,
	Trash2Icon,
} from "lucide-react";

const ICONS = {
	"chevron-left": ChevronLeftIcon,
	"chevron-right": ChevronRightIcon,
	edit: PencilIcon,
	plus: PlusIcon,
	trash: Trash2Icon,
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
	const Glyph = ICONS[name];
	return <Glyph aria-hidden="true" size={16} />;
}
