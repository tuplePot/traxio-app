import { Check, FolderPlus, MoreHorizontal, Pencil, Trash2, X } from "lucide-react"
import { TextInput } from "@/components/inputs/TextInput"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { useWatchlistGroups } from "../../hooks/useWatchlistGroups"

const ALL = "all"

interface GroupFilterProps {
  activeGroupId: string
  onSelectGroup: (id: string) => void
  groupsApi: ReturnType<typeof useWatchlistGroups>
  counts: Record<string, number>
}

/** Filter grup favorit: satu dropdown + menu kelola, bukan deretan tombol. */
export function GroupFilter({ activeGroupId, onSelectGroup, groupsApi, counts }: GroupFilterProps) {
  const {
    groups,
    editingGroupId,
    editingName,
    newGroupName,
    showNewGroup,
    editInputRef,
    newGroupInputRef,
    setEditingGroupId,
    setEditingName,
    setNewGroupName,
    setShowNewGroup,
    createGroup,
    renameGroup,
    deleteGroup,
  } = groupsApi
  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null
  const items = [
    { value: ALL, label: `Semua grup (${counts[ALL] ?? 0})` },
    ...groups.map((g) => ({ value: g.id, label: `${g.name} (${counts[g.id] ?? 0})` })),
  ]

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1">
        <Select value={activeGroupId} onValueChange={(v) => v && onSelectGroup(v)} items={items}>
          <SelectTrigger size="sm" aria-label="Filter grup" className="min-w-0 flex-1 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((it) => (
              <SelectItem key={it.value} value={it.value}>
                {it.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="ghost" size="icon-sm" aria-label="Kelola grup" className="text-muted-foreground" />
            }
          >
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={() => setShowNewGroup(true)}>
              <FolderPlus />
              Grup baru
            </DropdownMenuItem>
            {activeGroup && (
              <>
                <DropdownMenuItem
                  onClick={() => {
                    setEditingGroupId(activeGroup.id)
                    setEditingName(activeGroup.name)
                  }}
                >
                  <Pencil />
                  Ganti nama “{activeGroup.name}”
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => {
                    if (confirm(`Hapus grup "${activeGroup.name}"?`)) void deleteGroup(activeGroup.id)
                  }}
                >
                  <Trash2 />
                  Hapus grup
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {showNewGroup && (
        <InlineNameForm
          inputRef={newGroupInputRef}
          label="Nama grup baru"
          value={newGroupName}
          onChange={setNewGroupName}
          onSubmit={() =>
            createGroup().then((group) => {
              if (group) onSelectGroup(group.id)
            })
          }
          onCancel={() => {
            setShowNewGroup(false)
            setNewGroupName("")
          }}
        />
      )}
      {editingGroupId !== null && (
        <InlineNameForm
          inputRef={editInputRef}
          label="Nama baru grup"
          value={editingName}
          onChange={setEditingName}
          onSubmit={renameGroup}
          onCancel={() => setEditingGroupId(null)}
        />
      )}
    </div>
  )
}

interface InlineNameFormProps {
  inputRef: React.RefObject<HTMLInputElement | null>
  label: string
  value: string
  onChange: (v: string) => void
  onSubmit: () => unknown
  onCancel: () => void
}

function InlineNameForm({ inputRef, label, value, onChange, onSubmit, onCancel }: InlineNameFormProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void onSubmit()
      }}
      className="flex items-center gap-1"
    >
      <div className="min-w-0 flex-1">
        <TextInput
          ref={inputRef}
          aria-label={label}
          placeholder={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          enterKeyHint="done"
          className="h-8 text-xs"
        />
      </div>
      <Button type="submit" variant="ghost" size="icon-sm" aria-label="Simpan" disabled={!value.trim()} className="text-primary">
        <Check />
      </Button>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Batal" onClick={onCancel}>
        <X />
      </Button>
    </form>
  )
}
