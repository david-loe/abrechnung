import receipt from '../assets/receipt.svg?raw'

export function GET() {
  return new Response(receipt, { headers: { 'Content-Type': 'image/svg+xml' } })
}
