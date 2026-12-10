// Compiled by `npm run typecheck`, never run: the gift subpath's types the way an app calls them, through the
// package's own exports. Each `@ts-expect-error` marks a call the types must refuse.
import {
  CONTRACT_VERSION, GIFT_LIMITS, cleanName, cleanNote, giftFields, isApple, isEmail, isPhone, mailHref, smsHref,
  type GiftError, type GiftField, type GiftFieldsOptions, type GiftFieldsResult, type GiftInput, type GiftLimits,
} from '@pincast/placecard-kit/gift'

const is = <T>(v: T): T => v
is<string>(CONTRACT_VERSION)
is<GiftLimits>(GIFT_LIMITS)
is<number>(GIFT_LIMITS.name + GIFT_LIMITS.contact + GIFT_LIMITS.note)
// @ts-expect-error the limits are read-only
GIFT_LIMITS.name = 200
is<string>(cleanName('  Ann  '))
is<string>(cleanName(null))
is<string>(cleanNote('For you.\r\n'))
is<boolean>(isEmail('bo@example.com'))
is<boolean>(isPhone('+1 (212) 555-0100'))
is<boolean>(isApple())
is<boolean>(isApple(navigator))

// On the page as the fields are filled in, and on the server before it keeps them
function check(input: GiftInput, options?: GiftFieldsOptions): string[] {
  const got: GiftFieldsResult = giftFields(input, options)
  if (got.ok) return []
  const say: Record<GiftError, string> = { required: 'Fill this in', too_long: 'Shorter, please', not_contact: 'An email or a phone number' }
  return (Object.keys(got.errors) as GiftField[]).map((field) => say[got.errors[field] as GiftError])
}
check({ from: 'Ann', to: 'Bo', contact: 'bo@example.com', note: 'For you.' })
check({ to: 'Bo' }, { requireFrom: false })
check({ from: null, to: undefined })
is<GiftFieldsResult>(giftFields())
const result = giftFields({ from: 'Ann', to: 'Bo' })
is<string>(result.email)
is<string>(result.phone)
is<GiftError | undefined>(result.errors.contact)
// @ts-expect-error errors are only From, To, contact and note
void result.errors.name
// @ts-expect-error an error is one of the three codes
const word: GiftError = 'missing'
void word
// @ts-expect-error requireFrom is true or false
giftFields({ from: 'Ann' }, { requireFrom: 'no' })
// @ts-expect-error the fields are text
giftFields({ from: 1 })

// In the tap that sends
function onSend(phone: string, email: string, body: string): void {
  location.href = smsHref(phone, body)
  is<string>(smsHref(phone, body, navigator))
  is<string>(smsHref(null))
  is<string>(mailHref(email, 'A walk for you', body))
  is<string>(mailHref(email))
  // @ts-expect-error the phone number, or null or undefined, comes first
  smsHref()
  // @ts-expect-error the address, or null or undefined, comes first
  mailHref()
}

void onSend
