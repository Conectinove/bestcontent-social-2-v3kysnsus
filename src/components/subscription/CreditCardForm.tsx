import { useId } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { CreditCardData, CreditCardHolderInfo } from '@/services/asaas'

/**
 * Formulário de cartão de crédito do checkout Asaas.
 * Máscaras locais (apenas reformata — colar/autofill continuam funcionando);
 * os dados vão DIRETO para a Asaas na chamada create-payment e NUNCA são
 * persistidos localmente (backend asaas_billing.js).
 */

export interface CreditCardFormState {
  holderName: string
  number: string // formatado: 0000 0000 0000 0000
  expiry: string // formatado: MM/AAAA
  ccv: string
  cpf: string // formatado: 000.000.000-00
  email: string
  postalCode: string // formatado: 00000-000
  addressNumber: string
  addressComplement: string
  phone: string // formatado: (00) 00000-0000
}

export const emptyCreditCardForm: CreditCardFormState = {
  holderName: '',
  number: '',
  expiry: '',
  ccv: '',
  cpf: '',
  email: '',
  postalCode: '',
  addressNumber: '',
  addressComplement: '',
  phone: '',
}

const onlyDigits = (v: string) => v.replace(/\D/g, '')

function groupCardNumber(v: string): string {
  return onlyDigits(v)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ')
}

function maskExpiry(v: string): string {
  const d = onlyDigits(v).slice(0, 6)
  if (d.length <= 2) return d
  return d.slice(0, 2) + '/' + d.slice(2)
}

function maskCpf(v: string): string {
  const d = onlyDigits(v).slice(0, 11)
  return d
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2')
}

function maskCep(v: string): string {
  const d = onlyDigits(v).slice(0, 8)
  return d.length > 5 ? d.slice(0, 5) + '-' + d.slice(5) : d
}

function maskPhone(v: string): string {
  const d = onlyDigits(v)
    .replace(/^55(?=\d{10,11}$)/, '')
    .slice(0, 11)
  if (d.length <= 2) return d
  const ddd = `(${d.slice(0, 2)}) `
  const rest = d.slice(2)
  return rest.length > 8
    ? ddd + rest.slice(0, 5) + '-' + rest.slice(5)
    : ddd + rest.replace(/(\d{4})(\d{1,4})/, '$1-$2')
}

export type CreditCardFieldErrors = Partial<Record<keyof CreditCardFormState, string>>

/** Validação client-side (o backend valida de novo — fail-closed). */
export function validateCreditCardForm(state: CreditCardFormState): CreditCardFieldErrors {
  const errors: CreditCardFieldErrors = {}
  const digits = {
    number: onlyDigits(state.number),
    expiry: onlyDigits(state.expiry),
    ccv: onlyDigits(state.ccv),
    cpf: onlyDigits(state.cpf),
    postalCode: onlyDigits(state.postalCode),
    phone: onlyDigits(state.phone),
  }
  if (!state.holderName.trim()) errors.holderName = 'Informe o nome impresso no cartão'
  if (digits.number.length < 13 || digits.number.length > 19)
    errors.number = 'Informe o número completo do cartão'
  const mm = Number(digits.expiry.slice(0, 2))
  if (digits.expiry.length !== 6 || mm < 1 || mm > 12) errors.expiry = 'Validade no formato MM/AAAA'
  if (digits.ccv.length < 3 || digits.ccv.length > 4) errors.ccv = 'CVV de 3 ou 4 dígitos'
  if (digits.cpf.length !== 11) errors.cpf = 'Informe os 11 dígitos do CPF'
  if (!/\S+@\S+\.\S+/.test(state.email.trim())) errors.email = 'Informe um e-mail válido'
  if (digits.postalCode.length !== 8) errors.postalCode = 'Informe os 8 dígitos do CEP'
  if (!state.addressNumber.trim()) errors.addressNumber = 'Informe o número do endereço'
  if (digits.phone.length < 10 || digits.phone.length > 11)
    errors.phone = 'Telefone com DDD (10 ou 11 dígitos)'
  return errors
}

/** Converte o estado formatado para o payload do backend (sem pontuação). */
export function toCreateAsaasPaymentCard(state: CreditCardFormState): {
  creditCard: CreditCardData
  creditCardHolderInfo: CreditCardHolderInfo
} {
  const expiry = onlyDigits(state.expiry)
  return {
    creditCard: {
      holderName: state.holderName.trim(),
      number: onlyDigits(state.number),
      expiryMonth: expiry.slice(0, 2),
      expiryYear: expiry.slice(2),
      ccv: onlyDigits(state.ccv),
      cpf: onlyDigits(state.cpf),
    },
    creditCardHolderInfo: {
      name: state.holderName.trim(),
      email: state.email.trim(),
      postalCode: onlyDigits(state.postalCode),
      addressNumber: state.addressNumber.trim(),
      addressComplement: state.addressComplement.trim(),
      phone: onlyDigits(state.phone),
    },
  }
}

interface CreditCardFieldsProps {
  value: CreditCardFormState
  errors: CreditCardFieldErrors
  onChange: (patch: Partial<CreditCardFormState>) => void
}

export function CreditCardFields({ value, errors, onChange }: CreditCardFieldsProps) {
  const uid = useId()
  const id = (k: string) => `cc-${uid}-${k}`
  const err = (k: keyof CreditCardFormState) => errors[k] as string | undefined

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold text-foreground">Dados do cartão</p>
      <div className="grid gap-1.5">
        <Label htmlFor={id('holderName')} className="text-xs text-muted-foreground">
          Titular do cartão
        </Label>
        <Input
          id={id('holderName')}
          name="cc-name"
          autoComplete="cc-name"
          value={value.holderName}
          onChange={(e) => onChange({ holderName: e.target.value })}
          aria-invalid={!!err('holderName')}
          className="h-10 rounded-xl text-sm bg-background"
          placeholder="Como está impresso no cartão"
        />
        {err('holderName') && <p className="text-[11px] text-red-600">{err('holderName')}</p>}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={id('number')} className="text-xs text-muted-foreground">
          Número do cartão
        </Label>
        <Input
          id={id('number')}
          name="cc-number"
          autoComplete="cc-number"
          inputMode="numeric"
          value={value.number}
          onChange={(e) => onChange({ number: groupCardNumber(e.target.value) })}
          aria-invalid={!!err('number')}
          className="h-10 rounded-xl text-sm bg-background font-mono"
          placeholder="0000 0000 0000 0000"
        />
        {err('number') && <p className="text-[11px] text-red-600">{err('number')}</p>}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="grid gap-1.5">
          <Label htmlFor={id('expiry')} className="text-xs text-muted-foreground">
            Validade
          </Label>
          <Input
            id={id('expiry')}
            name="cc-exp"
            autoComplete="cc-exp"
            inputMode="numeric"
            value={value.expiry}
            onChange={(e) => onChange({ expiry: maskExpiry(e.target.value) })}
            aria-invalid={!!err('expiry')}
            className="h-10 rounded-xl text-sm bg-background"
            placeholder="MM/AAAA"
          />
          {err('expiry') && <p className="text-[11px] text-red-600">{err('expiry')}</p>}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={id('ccv')} className="text-xs text-muted-foreground">
            CVV
          </Label>
          <Input
            id={id('ccv')}
            name="cc-csc"
            autoComplete="cc-csc"
            inputMode="numeric"
            value={value.ccv}
            onChange={(e) => onChange({ ccv: onlyDigits(e.target.value).slice(0, 4) })}
            aria-invalid={!!err('ccv')}
            className="h-10 rounded-xl text-sm bg-background"
            placeholder="123"
          />
          {err('ccv') && <p className="text-[11px] text-red-600">{err('ccv')}</p>}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={id('cpf')} className="text-xs text-muted-foreground">
            CPF do titular
          </Label>
          <Input
            id={id('cpf')}
            name="cpf"
            inputMode="numeric"
            value={value.cpf}
            onChange={(e) => onChange({ cpf: maskCpf(e.target.value) })}
            aria-invalid={!!err('cpf')}
            className="h-10 rounded-xl text-sm bg-background"
            placeholder="000.000.000-00"
          />
          {err('cpf') && <p className="text-[11px] text-red-600">{err('cpf')}</p>}
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={id('email')} className="text-xs text-muted-foreground">
          E-mail do titular
        </Label>
        <Input
          id={id('email')}
          name="email"
          type="email"
          autoComplete="email"
          spellCheck={false}
          value={value.email}
          onChange={(e) => onChange({ email: e.target.value })}
          aria-invalid={!!err('email')}
          className="h-10 rounded-xl text-sm bg-background"
          placeholder="voce@exemplo.com"
        />
        {err('email') && <p className="text-[11px] text-red-600">{err('email')}</p>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-1.5">
          <Label htmlFor={id('postalCode')} className="text-xs text-muted-foreground">
            CEP de cobrança
          </Label>
          <Input
            id={id('postalCode')}
            name="postalCode"
            autoComplete="postal-code"
            inputMode="numeric"
            value={value.postalCode}
            onChange={(e) => onChange({ postalCode: maskCep(e.target.value) })}
            aria-invalid={!!err('postalCode')}
            className="h-10 rounded-xl text-sm bg-background"
            placeholder="00000-000"
          />
          {err('postalCode') && <p className="text-[11px] text-red-600">{err('postalCode')}</p>}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={id('phone')} className="text-xs text-muted-foreground">
            Telefone
          </Label>
          <Input
            id={id('phone')}
            name="phone"
            type="tel"
            autoComplete="tel-national"
            inputMode="numeric"
            value={value.phone}
            onChange={(e) => onChange({ phone: maskPhone(e.target.value) })}
            aria-invalid={!!err('phone')}
            className="h-10 rounded-xl text-sm bg-background"
            placeholder="(00) 00000-0000"
          />
          {err('phone') && <p className="text-[11px] text-red-600">{err('phone')}</p>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-1.5">
          <Label htmlFor={id('addressNumber')} className="text-xs text-muted-foreground">
            Número do endereço
          </Label>
          <Input
            id={id('addressNumber')}
            name="addressNumber"
            inputMode="numeric"
            autoComplete="off"
            value={value.addressNumber}
            onChange={(e) => onChange({ addressNumber: onlyDigits(e.target.value).slice(0, 8) })}
            aria-invalid={!!err('addressNumber')}
            className="h-10 rounded-xl text-sm bg-background"
            placeholder="123"
          />
          {err('addressNumber') && (
            <p className="text-[11px] text-red-600">{err('addressNumber')}</p>
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={id('addressComplement')} className="text-xs text-muted-foreground">
            Complemento <span className="font-normal">(opcional)</span>
          </Label>
          <Input
            id={id('addressComplement')}
            name="addressComplement"
            autoComplete="off"
            value={value.addressComplement}
            onChange={(e) => onChange({ addressComplement: e.target.value })}
            className="h-10 rounded-xl text-sm bg-background"
            placeholder="Apto 42"
          />
        </div>
      </div>
    </div>
  )
}
