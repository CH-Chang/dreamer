import {
  MIN_MATCH_AGE,
  REGION_KEYS,
  REGIONS,
  type Gender,
  type MatchProfile,
  type MatchProfileInput,
  type Region,
} from '@dreamer/core'
import { useId, useState } from 'react'
import { localDate } from '../../shared/dates'
import { CustomSelect } from '../../shared/ui/CustomSelect'
import { DreamButton } from '../../shared/ui/motion'
import { ErrorText } from '../../shared/ui/Notice'
import { useAction } from '../../shared/use-action'
import { genderNames } from './names'
import { Picks } from './Picks'
import { saveMatchProfile } from './use-matching'
import { WishField } from './WishField'

const genders = (['female', 'male', 'nonbinary', 'private'] as const).map((value) => ({
  value,
  label: genderNames[value],
}))
const regions = REGION_KEYS.map((value) => ({ value, label: REGIONS[value] }))

interface Props {
  profile: MatchProfile | null
  action: string
  onSaved?: () => void
}

export function MatchForm({ profile, action, onSaved }: Props) {
  const id = useId()
  const [gender, setGender] = useState<Gender | null>(profile?.gender ?? null)
  const [birthYear, setBirthYear] = useState(profile ? String(profile.birthYear) : '')
  const [region, setRegion] = useState<Region | ''>(profile?.region ?? '')
  const [friends, setFriends] = useState<Gender[] | null>(profile ? profile.friends : [])
  const [romance, setRomance] = useState<Gender[] | null>(profile?.romance ?? null)
  const [wantedRegions, setWantedRegions] = useState<Region[]>(profile?.wantedRegions ?? [])
  const [minAge, setMinAge] = useState(String(profile?.minAge ?? MIN_MATCH_AGE))
  const [maxAge, setMaxAge] = useState(profile?.maxAge ? String(profile.maxAge) : '')
  const { run, busy, error } = useAction(async (input: MatchProfileInput) => {
    await saveMatchProfile(input)
    onSaved?.()
  })
  const lockedUntil = profile?.genderChangeableAt
  const isGenderLocked = lockedUntil != null && Date.parse(lockedUntil) > Date.now()
  const hasWish = friends !== null || romance !== null
  const canSave = gender !== null && birthYear.length === 4 && region !== '' && minAge !== '' && hasWish

  return (
    <form
      className="grid gap-7"
      onSubmit={(event) => {
        event.preventDefault()
        if (!canSave) return
        void run({
          gender,
          birthYear: Number(birthYear),
          region,
          friends,
          romance,
          wantedRegions,
          minAge: Number(minAge),
          maxAge: maxAge ? Number(maxAge) : null,
        })
      }}
    >
      <div>
        <Picks
          label="性別"
          choices={genders}
          picked={gender ? [gender] : []}
          disabled={isGenderLocked}
          onPick={setGender}
        />
        <p className="mt-1.5 text-label text-fore-dim">
          {isGenderLocked ? `${localDate(lockedUntil)}後可以更改。` : '每 30 天可以更改一次。'}
          選「不透露」時，只有想認識所有人的人會遇見你。
        </p>
      </div>
      <div className="flex flex-wrap gap-6">
        <NumberField label="出生年" value={birthYear} digits={4} placeholder="西元年" onChange={setBirthYear} />
        <div className="min-w-36 flex-1">
          <label htmlFor={`${id}-region`} className="field-label">
            地區
          </label>
          <CustomSelect<Region | ''>
            id={`${id}-region`}
            value={region}
            onChange={setRegion}
            options={region ? regions : [{ value: '', label: '請選擇' }, ...regions]}
            disabled={busy}
          />
        </div>
      </div>
      <fieldset className="grid min-w-0 gap-4">
        <legend className="mb-1 font-serif text-lg">想認識誰</legend>
        <p className="text-sm text-fore-dim">這些選擇只用來配對，不會顯示給任何人，認出彼此後也不會。</p>
        <WishField label="交朋友" value={friends} onChange={setFriends} />
        <WishField
          label="發展感情"
          value={romance}
          notice={profile?.romance ? undefined : '不會顯示你的選擇，但只找感情的人看到你時，可能猜得到。'}
          onChange={setRomance}
        />
        {!hasWish && <p className="field-error">至少要開啟一項。</p>}
      </fieldset>
      <Picks
        label="對方的地區"
        all="任何地方"
        choices={regions}
        picked={wantedRegions}
        onPick={(value) =>
          setWantedRegions((picked) =>
            picked.includes(value) ? picked.filter((other) => other !== value) : [...picked, value],
          )
        }
        onAll={() => setWantedRegions([])}
      />
      <fieldset>
        <legend className="field-label">對方的年齡</legend>
        <div className="flex gap-6">
          <NumberField label="最小" value={minAge} digits={2} onChange={setMinAge} />
          <NumberField label="最大" value={maxAge} digits={3} placeholder="不限" onChange={setMaxAge} />
        </div>
      </fieldset>
      {profile && <p className="text-sm text-fore-dim">更改後，明天的夢友開始使用新的條件。</p>}
      <ErrorText>{error}</ErrorText>
      <DreamButton loading={busy} disabled={!canSave} className="justify-self-start">
        {action}
      </DreamButton>
    </form>
  )
}

interface NumberProps {
  label: string
  value: string
  digits: number
  placeholder?: string
  onChange: (value: string) => void
}

function NumberField({ label, value, digits, placeholder, onChange }: NumberProps) {
  const id = useId()

  return (
    <div className="w-28">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, '').slice(0, digits))}
        className="field tabular-nums"
      />
    </div>
  )
}
