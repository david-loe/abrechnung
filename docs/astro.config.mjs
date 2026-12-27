import starlight from '@astrojs/starlight'
import { defineConfig } from 'astro/config'
import { readProcesses } from './scripts/schema.ts'

const groups = Map.groupBy(readProcesses(), (process) => process.category)

export default defineConfig({
  site: 'https://david-loe.github.io',
  base: '/abrechnung',
  trailingSlash: 'always',
  integrations: [
    starlight({
      title: 'abrechnung',
      logo: { src: './src/assets/receipt.svg', alt: '' },
      components: { SocialIcons: './src/components/ProjectLinks.astro' },
      social: [{ icon: 'seti:docker', label: 'Docker Hub', href: 'https://hub.docker.com/u/davidloe' }],
      locales: { root: { label: 'Deutsch', lang: 'de' } },
      sidebar: [
        { label: 'Überblick', link: '/' },
        { label: 'Einstieg', items: ['erste-schritte', 'status', 'vertretung'] },
        { label: 'Einreichen', items: ['auslagen', 'belege', 'reisekosten', 'vorschuesse', 'krankenkosten'] },
        { label: 'Genehmigen und prüfen', items: ['genehmigung', 'pruefung'] },
        { label: 'Buchhaltung', items: ['buchhaltung'] },
        {
          label: 'Administration',
          items: ['einrichtung', 'berechtigungen', 'stammdaten', 'einstellungen', 'reiseeinstellungen', 'druckeinstellungen']
        },
        { label: 'Integrationen und Wartung', items: ['integrationen', 'webhooks', 'aufbewahrung'] },
        {
          label: 'Schritt für Schritt',
          items: Array.from(groups, ([label, items]) => ({ label, collapsed: true, items: items.map(({ id }) => `anleitungen/${id}`) }))
        },
        { label: 'Betrieb', items: ['hosting', 'production-setup', 'betrieb'] },
        { label: 'REST-API', link: '/api/' }
      ],
      customCss: ['./src/style.css']
    })
  ]
})
