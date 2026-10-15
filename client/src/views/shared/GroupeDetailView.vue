<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check, CircleMinus, Clock, Plus } from 'lucide-vue-next'
import { referentielApi } from '@/api'
import type { Inscription } from '@/api/types'
import AppDialog from '@/components/ui/AppDialog.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'
import { formatCivilDate, todayIso } from '@/utils/dates'
import { fullName, sortableName } from '@/utils/labels'

// US10 / US11 : inscriptions d'un groupe, sorties, suppression refusée si des séances existent.
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toasts = useToastStore()
const id = String(route.params.id)
const isGestion = computed(() => auth.role === 'gestionnaire')
const listPath = computed(() => (isGestion.value ? '/gestion/groupes' : '/formateur/groupes'))

const groupe = useAsync(() => referentielApi.groupe(id))
const formations = useAsync(referentielApi.formations)
onMounted(() => Promise.all([groupe.run(), formations.run()]))

const g = computed(() => groupe.data.value)
const modules = computed(
  () => formations.data.value?.find((f) => f.id === g.value?.formation.id)?.modules ?? [],
)
const inscriptions = computed(() =>
  [...(g.value?.inscriptions ?? [])].sort((a, b) =>
    sortableName(a.apprenant).localeCompare(sortableName(b.apprenant), 'fr'),
  ),
)

const COMPTE = {
  actif: { label: 'Actif', icon: Check, cls: 'ok' },
  premiere_connexion: { label: '1re connexion attendue', icon: Clock, cls: 'wait' },
  desactive: { label: 'Désactivé', icon: CircleMinus, cls: 'off' },
} as const

// --- Dialogues ---
type Dialog = 'inscrire' | 'modifier' | 'sortir' | 'supprimer' | null
const dialog = ref<Dialog>(null)
const saving = ref(false)
const formError = ref<string | null>(null)
const inscription = reactive({
  identifiant: '',
  prenom: '',
  nom: '',
  email: '',
  dateEntree: todayIso(),
})
const edition = reactive({ libelle: '', annee: 2026 })
const sortie = reactive({ cible: null as Inscription | null, date: todayIso() })

function open(kind: Exclude<Dialog, null>, cible?: Inscription) {
  formError.value = null
  if (kind === 'inscrire')
    Object.assign(inscription, {
      identifiant: '',
      prenom: '',
      nom: '',
      email: '',
      dateEntree: todayIso(),
    })
  if (kind === 'modifier' && g.value)
    Object.assign(edition, { libelle: g.value.libelle, annee: g.value.annee })
  if (kind === 'sortir') Object.assign(sortie, { cible, date: todayIso() })
  dialog.value = kind
}

async function run(action: () => Promise<unknown>, message: string) {
  saving.value = true
  formError.value = null
  try {
    await action()
    toasts.success(message)
    dialog.value = null
    await groupe.run()
  } catch (err) {
    formError.value = errorMessage(err)
  } finally {
    saving.value = false
  }
}

const inscrire = () =>
  run(
    () =>
      referentielApi.inscrire(id, {
        identifiant: inscription.identifiant,
        prenom: inscription.prenom,
        nom: inscription.nom,
        email: inscription.email || undefined,
        dateEntree: inscription.dateEntree,
      }),
    `Inscription de ${inscription.prenom} ${inscription.nom} enregistrée.`,
  )
const modifier = () =>
  run(
    () => referentielApi.updateGroupe(id, { formationId: g.value!.formation.id, ...edition }),
    'Groupe modifié.',
  )
const faireSortir = () =>
  run(
    () => referentielApi.faireSortir(id, sortie.cible!.apprenant.id, sortie.date),
    `Sortie de ${fullName(sortie.cible!.apprenant)} enregistrée.`,
  )

async function supprimer() {
  saving.value = true
  try {
    await referentielApi.deleteGroupe(id)
    toasts.success('Groupe supprimé.')
    await router.replace(listPath.value)
  } catch (err) {
    formError.value = errorMessage(err)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <nav class="crumbs" aria-label="Fil d'Ariane">
    <RouterLink :to="listPath">{{ isGestion ? 'Groupes' : 'Mes groupes' }}</RouterLink>
    <span aria-hidden="true">/</span>
    <span v-if="g">{{ g.formation.code }}, groupe {{ g.libelle }}</span>
  </nav>

  <p v-if="groupe.error.value" class="notice notice-error">{{ groupe.error.value }}</p>

  <template v-if="g">
    <header class="page-head">
      <div>
        <h1>{{ g.formation.code }}, groupe {{ g.libelle }}</h1>
        <p class="muted sub">{{ g.formation.intitule }}, promotion {{ g.annee }}</p>
      </div>
      <div v-if="isGestion" class="head-actions">
        <button type="button" class="btn btn-ghost" @click="open('modifier')">
          Modifier le groupe…
        </button>
        <button type="button" class="btn btn-primary" @click="open('inscrire')">
          <Plus aria-hidden="true" /> Inscrire un apprenant…
        </button>
      </div>
    </header>

    <div class="layout">
      <section class="card members">
        <header class="members-head">
          <h2>
            {{ g.actifs }} apprenant{{ g.actifs > 1 ? 's' : '' }} actif{{ g.actifs > 1 ? 's' : '' }}
          </h2>
          <span v-if="g.sortis" class="muted"
            >et {{ g.sortis }} sorti{{ g.sortis > 1 ? 's' : '' }}</span
          >
        </header>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Apprenant</th>
                <th>Identifiant</th>
                <th>Entrée</th>
                <th>Sortie</th>
                <th>Compte</th>
                <th v-if="isGestion"><span class="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="i in inscriptions"
                :key="i.apprenant.id"
                :class="{ 'is-muted': i.compte === 'desactive' }"
              >
                <td>
                  <strong>{{ sortableName(i.apprenant) }}</strong>
                </td>
                <td class="mono">{{ i.apprenant.identifiant }}</td>
                <td class="tabular">{{ formatCivilDate(i.dateEntree) }}</td>
                <td class="tabular">{{ i.dateSortie ? formatCivilDate(i.dateSortie) : '—' }}</td>
                <td>
                  <span class="compte" :class="COMPTE[i.compte].cls">
                    <component :is="COMPTE[i.compte].icon" aria-hidden="true" />
                    {{ COMPTE[i.compte].label }}
                  </span>
                </td>
                <td v-if="isGestion" class="num">
                  <button
                    v-if="!i.dateSortie"
                    type="button"
                    class="link"
                    @click="open('sortir', i)"
                  >
                    Faire sortir…
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <aside class="aside">
        <section class="card card-pad">
          <h2 class="card-title">Modules de la formation</h2>
          <ul class="modules">
            <li v-for="m in modules" :key="m.id"><ModuleTag :module="m" /> {{ m.intitule }}</li>
          </ul>
        </section>

        <section v-if="isGestion" class="card card-pad">
          <h2 class="card-title">Supprimer le groupe</h2>
          <p v-if="g.seances" class="muted">
            Impossible tant que le groupe a des séances : {{ g.seances }}
            {{ g.seances > 1 ? 'sont rattachées' : 'est rattachée' }} à ce groupe.
          </p>
          <p v-else class="muted">Le groupe n'a aucune séance : il peut être supprimé.</p>
          <button
            type="button"
            class="btn"
            :class="g.seances ? 'btn-pending' : 'btn-danger'"
            :disabled="g.seances > 0"
            @click="open('supprimer')"
          >
            Supprimer…
          </button>
        </section>
      </aside>
    </div>
  </template>

  <AppDialog :open="dialog === 'inscrire'" title="Inscrire un apprenant" @close="dialog = null">
    <form class="form-grid" @submit.prevent="inscrire">
      <label class="field">
        <span>Identifiant Keycloak</span>
        <input
          v-model="inscription.identifiant"
          class="input mono"
          required
          pattern="[A-Za-z0-9._\-]{2,40}"
          placeholder="prenom.nom"
        />
        <span class="field-hint">Le compte sera rattaché à sa première connexion.</span>
      </label>
      <div class="form-row">
        <label class="field">
          <span>Prénom</span>
          <input v-model="inscription.prenom" class="input" required maxlength="60" />
        </label>
        <label class="field">
          <span>Nom</span>
          <input v-model="inscription.nom" class="input" required maxlength="60" />
        </label>
      </div>
      <div class="form-row">
        <label class="field">
          <span>E-mail (facultatif)</span>
          <input v-model="inscription.email" class="input" type="email" />
        </label>
        <label class="field">
          <span>Date d'entrée</span>
          <input v-model="inscription.dateEntree" class="input" type="date" required />
        </label>
      </div>
      <p v-if="formError" class="notice notice-error">{{ formError }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="dialog = null">Annuler</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">Inscrire</button>
      </div>
    </form>
  </AppDialog>

  <AppDialog :open="dialog === 'modifier'" title="Modifier le groupe" @close="dialog = null">
    <form class="form-grid" @submit.prevent="modifier">
      <div class="form-row">
        <label class="field">
          <span>Libellé</span>
          <input v-model="edition.libelle" class="input" required maxlength="60" />
        </label>
        <label class="field">
          <span>Promotion</span>
          <input
            v-model.number="edition.annee"
            class="input"
            type="number"
            min="2000"
            max="2100"
            required
          />
        </label>
      </div>
      <p v-if="formError" class="notice notice-error">{{ formError }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="dialog = null">Annuler</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">Enregistrer</button>
      </div>
    </form>
  </AppDialog>

  <AppDialog
    :open="dialog === 'sortir'"
    :title="sortie.cible ? `Faire sortir ${fullName(sortie.cible.apprenant)}` : ''"
    @close="dialog = null"
  >
    <form class="form-grid" @submit.prevent="faireSortir">
      <p class="muted">
        L'apprenant n'apparaîtra plus sur les feuilles des séances à partir de cette date. Ses
        émargements passés sont conservés.
      </p>
      <label class="field">
        <span>Date de sortie</span>
        <input v-model="sortie.date" class="input" type="date" required />
      </label>
      <p v-if="formError" class="notice notice-error">{{ formError }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="dialog = null">Annuler</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">
          Confirmer la sortie
        </button>
      </div>
    </form>
  </AppDialog>

  <AppDialog :open="dialog === 'supprimer'" title="Supprimer le groupe ?" @close="dialog = null">
    <p class="muted">
      Le groupe et ses inscriptions seront supprimés. Cette action est définitive.
    </p>
    <p v-if="formError" class="notice notice-error">{{ formError }}</p>
    <div class="actions">
      <button type="button" class="btn btn-ghost" @click="dialog = null">Annuler</button>
      <button type="button" class="btn btn-danger" :disabled="saving" @click="supprimer">
        Supprimer
      </button>
    </div>
  </AppDialog>
</template>

<style scoped>
.crumbs {
  display: flex;
  gap: 0.6rem;
  margin-bottom: 1rem;
  color: var(--c-muted);
}

.crumbs a {
  color: var(--c-ink);
  font-weight: 700;
}

.page-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem 2rem;
  margin-bottom: 1.75rem;
}

.sub {
  margin-top: 0.4rem;
  font-size: 1.15rem;
}

.head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 400px;
  align-items: start;
  gap: 2rem;
}

.members {
  overflow: hidden;
}

.members-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  padding: 1.4rem 1.5rem 1rem;
}

.compte {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 700;
}

.compte svg {
  width: 1.05em;
}

.compte.ok {
  color: var(--c-present);
}

.compte.wait {
  color: var(--c-late);
}

.compte.off {
  color: var(--c-muted);
}

.aside {
  display: grid;
  gap: 1.25rem;
}

.aside .btn {
  margin-top: 1rem;
}

.modules {
  display: grid;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: 0.5rem;
}

@media (max-width: 1200px) {
  .layout {
    grid-template-columns: 1fr;
  }
}
</style>
