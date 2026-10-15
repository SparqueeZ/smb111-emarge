<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import { Plus } from 'lucide-vue-next'
import { referentielApi } from '@/api'
import type { Formation } from '@/api/types'
import AppDialog from '@/components/ui/AppDialog.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import { errorMessage, useAsync } from '@/composables/useAsync'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'

// US10 : formations et groupes. Lecture seule pour l'équipe pédagogique (« Mes groupes »).
const auth = useAuthStore()
const toasts = useToastStore()
const router = useRouter()
const isGestion = computed(() => auth.role === 'gestionnaire')
const base = computed(() => (isGestion.value ? '/gestion/groupes' : '/formateur/groupes'))

const groupes = useAsync(() => referentielApi.groupes())
const formations = useAsync(referentielApi.formations)
const reload = () => Promise.all([groupes.run(), formations.run()])
onMounted(reload)

// --- Dialogues de création (gestion) ---
type DialogKind = 'groupe' | 'formation' | 'module' | null
const dialog = ref<DialogKind>(null)
const saving = ref(false)
const formError = ref<string | null>(null)
const groupeForm = reactive({ formationId: '', libelle: '', annee: new Date().getFullYear() })
const formationForm = reactive({ code: '', intitule: '' })
const moduleForm = reactive({
  formation: null as Formation | null,
  code: '',
  intitule: '',
  couleur: '#046a7d',
})

function openDialog(kind: Exclude<DialogKind, null>, formation?: Formation) {
  formError.value = null
  if (kind === 'groupe') groupeForm.formationId = formations.data.value?.[0]?.id ?? ''
  if (kind === 'module')
    Object.assign(moduleForm, { formation, code: '', intitule: '', couleur: '#046a7d' })
  if (kind === 'formation') Object.assign(formationForm, { code: '', intitule: '' })
  dialog.value = kind
}

async function submit(action: () => Promise<unknown>, message: string) {
  saving.value = true
  formError.value = null
  try {
    await action()
    toasts.success(message)
    dialog.value = null
    await reload()
  } catch (err) {
    formError.value = errorMessage(err)
  } finally {
    saving.value = false
  }
}

const createGroupe = () =>
  submit(() => referentielApi.createGroupe({ ...groupeForm }), 'Groupe créé.')
const createFormation = () =>
  submit(() => referentielApi.createFormation({ ...formationForm }), 'Formation créée.')
const createModule = () =>
  submit(
    () =>
      referentielApi.createModule(moduleForm.formation!.id, {
        code: moduleForm.code,
        intitule: moduleForm.intitule,
        couleur: moduleForm.couleur,
      }),
    'Module ajouté.',
  )
</script>

<template>
  <header class="page-head">
    <h1>{{ isGestion ? 'Groupes' : 'Mes groupes' }}</h1>
    <button v-if="isGestion" type="button" class="btn btn-primary" @click="openDialog('groupe')">
      <Plus aria-hidden="true" /> Nouveau groupe…
    </button>
  </header>

  <p v-if="groupes.error.value" class="notice notice-error">{{ groupes.error.value }}</p>

  <section class="card">
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr>
            <th>Groupe</th>
            <th>Formation</th>
            <th>Promotion</th>
            <th class="num">Apprenants actifs</th>
            <th class="num">Séances</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="g in groupes.data.value"
            :key="g.id"
            class="is-clickable"
            tabindex="0"
            @click="router.push(`${base}/${g.id}`)"
            @keydown.enter="router.push(`${base}/${g.id}`)"
          >
            <td>
              <strong>{{ g.formation.code }}, groupe {{ g.libelle }}</strong>
            </td>
            <td>{{ g.formation.intitule }}</td>
            <td>{{ g.annee }}</td>
            <td class="num">
              {{ g.actifs
              }}<span v-if="g.sortis" class="muted">
                (+{{ g.sortis }} sorti{{ g.sortis > 1 ? 's' : '' }})</span
              >
            </td>
            <td class="num">{{ g.seances }}</td>
          </tr>
          <tr v-if="groupes.data.value && !groupes.data.value.length">
            <td colspan="5" class="muted">Aucun groupe.</td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>

  <template v-if="isGestion">
    <header class="section-head">
      <h2 class="section-title">Formations et modules</h2>
      <button type="button" class="btn btn-ghost" @click="openDialog('formation')">
        <Plus aria-hidden="true" /> Nouvelle formation…
      </button>
    </header>
    <div class="formations">
      <article v-for="f in formations.data.value" :key="f.id" class="card card-pad">
        <h3>{{ f.code }}, {{ f.intitule }}</h3>
        <p class="muted">{{ f.groupes }} groupe{{ f.groupes > 1 ? 's' : '' }}</p>
        <ul class="modules">
          <li v-for="m in f.modules" :key="m.id"><ModuleTag :module="m" /> {{ m.intitule }}</li>
        </ul>
        <button type="button" class="link" @click="openDialog('module', f)">
          Ajouter un module…
        </button>
      </article>
    </div>
  </template>

  <AppDialog :open="dialog === 'groupe'" title="Nouveau groupe" @close="dialog = null">
    <form class="form-grid" @submit.prevent="createGroupe">
      <label class="field">
        <span>Formation</span>
        <select v-model="groupeForm.formationId" class="select" required>
          <option v-for="f in formations.data.value" :key="f.id" :value="f.id">
            {{ f.code }}, {{ f.intitule }}
          </option>
        </select>
      </label>
      <div class="form-row">
        <label class="field">
          <span>Libellé</span>
          <input
            v-model="groupeForm.libelle"
            class="input"
            placeholder="C"
            required
            maxlength="60"
          />
        </label>
        <label class="field">
          <span>Promotion</span>
          <input
            v-model.number="groupeForm.annee"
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
        <button type="submit" class="btn btn-primary" :disabled="saving">Créer le groupe</button>
      </div>
    </form>
  </AppDialog>

  <AppDialog :open="dialog === 'formation'" title="Nouvelle formation" @close="dialog = null">
    <form class="form-grid" @submit.prevent="createFormation">
      <label class="field">
        <span>Code</span>
        <input
          v-model="formationForm.code"
          class="input"
          placeholder="SMB112"
          required
          maxlength="20"
        />
      </label>
      <label class="field">
        <span>Intitulé</span>
        <input v-model="formationForm.intitule" class="input" required maxlength="120" />
      </label>
      <p v-if="formError" class="notice notice-error">{{ formError }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="dialog = null">Annuler</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">Créer la formation</button>
      </div>
    </form>
  </AppDialog>

  <AppDialog
    :open="dialog === 'module'"
    :title="`Ajouter un module à ${moduleForm.formation?.code ?? ''}`"
    @close="dialog = null"
  >
    <form class="form-grid" @submit.prevent="createModule">
      <div class="form-row">
        <label class="field">
          <span>Code (2 à 4 lettres)</span>
          <input
            v-model="moduleForm.code"
            class="input"
            required
            minlength="2"
            maxlength="4"
            placeholder="SEC"
          />
        </label>
        <label class="field">
          <span>Couleur</span>
          <input v-model="moduleForm.couleur" class="input color" type="color" />
        </label>
      </div>
      <label class="field">
        <span>Intitulé</span>
        <input v-model="moduleForm.intitule" class="input" required maxlength="120" />
      </label>
      <p class="field-hint">
        Aperçu :
        <ModuleTag
          :module="{ code: moduleForm.code.toUpperCase() || 'XXX', couleur: moduleForm.couleur }"
        />
        (texte blanc : choisissez une couleur foncée pour le contraste).
      </p>
      <p v-if="formError" class="notice notice-error">{{ formError }}</p>
      <div class="actions">
        <button type="button" class="btn btn-ghost" @click="dialog = null">Annuler</button>
        <button type="submit" class="btn btn-primary" :disabled="saving">Ajouter</button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
.page-head,
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
}

.page-head {
  margin-bottom: 1.75rem;
}

.section-head {
  margin-top: 1rem;
}

.formations {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: 1rem;
}

.modules {
  display: grid;
  gap: 0.5rem;
  margin: 1rem 0;
  padding: 0;
  list-style: none;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

.color {
  padding: 0.25rem;
}
</style>
