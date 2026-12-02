import { Field } from "@/components/common/bits";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { CAMPAIGN_TYPES, CAMPAIGN_TYPE_LABELS } from "@/lib/labels";
import type { Campaign, Department } from "@/types/database";

export function CampaignFields({
  departments,
  campaign,
  startsOn,
  endsOn,
  disabled,
}: {
  departments: Department[];
  campaign?: Campaign;
  startsOn: string;
  endsOn: string;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="grid gap-4 disabled:opacity-80">
      <div className="grid gap-4 @md:grid-cols-2">
        <Field label="Campaign name" name="title" defaultValue={campaign?.title} placeholder="December Brand Engagement Challenge" required className="sm:col-span-2" />
        <Field label="Type" name="campaign_type">
          <NativeSelect
            id="campaign_type"
            name="campaign_type"
            options={CAMPAIGN_TYPES.map((t) => ({ value: t, label: CAMPAIGN_TYPE_LABELS[t] }))}
            defaultValue={campaign?.campaign_type ?? "monthly"}
          />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Starts" name="starts_on" type="date" defaultValue={startsOn} required />
          <Field label="Ends" name="ends_on" type="date" defaultValue={endsOn} required />
        </div>
      </div>
      <Field label="Description" name="description">
        <Textarea id="description" name="description" rows={3} defaultValue={campaign?.description ?? ""} placeholder="What is this campaign about?" />
      </Field>
      <Field label="Rules and participation requirements" name="rules">
        <Textarea id="rules" name="rules" rows={3} defaultValue={campaign?.rules ?? ""} placeholder="e.g. Comments must be at least 5 words. One submission per challenge." />
      </Field>
      {departments.length ? (
        <div className="grid gap-2">
          <p className="text-sm font-medium">Participating departments</p>
          <p className="text-muted-foreground text-xs">Leave all unticked to open the campaign to everyone.</p>
          <div className="flex flex-wrap gap-2">
            {departments.map((d) => (
              <label key={d.id} className="has-[:checked]:border-primary has-[:checked]:bg-secondary flex items-center gap-2 rounded-full border bg-white px-3 py-1.5 text-sm">
                <input type="checkbox" name="department_ids" value={d.id} defaultChecked={campaign?.department_ids.includes(d.id)} className="accent-primary" />
                {d.name}
              </label>
            ))}
          </div>
        </div>
      ) : null}
    </fieldset>
  );
}
