import type { Catalog } from "@/lib/i18n/core";

/** Sign-in and first setup. */
export const auth = {
  "auth.signIn": { en: "Sign in", it: "Accedi" },
  "auth.lead": { en: "Control of your home network.", it: "Il controllo della tua rete di casa." },
  "auth.username": { en: "Username", it: "Nome utente" },
  "auth.password": { en: "Password", it: "Password" },
  "auth.showPassword": { en: "Show: {field}", it: "Mostra: {field}" },
  "auth.or": { en: "or", it: "oppure" },
  "auth.signInWith": { en: "Sign in with {name}", it: "Accedi con {name}" },
  "auth.providerDown": { en: "{name} does not answer", it: "{name} non risponde" },
  "auth.providerDownText": { en: "The button comes back on its own when the provider can be reached.", it: "Il pulsante torna da solo quando il provider è raggiungibile." },

  "auth.wrongTitle": { en: "Could not sign you in", it: "Accesso non riuscito" },
  "auth.wrongText": { en: "Wrong username or password.", it: "Nome utente o password non corretti." },
  "auth.deniedTitle": { en: "This account is not allowed to use Janus", it: "Questo account non può usare Janus" },
  "auth.deniedText": { en: "Your email address is not among the allowed ones. Ask whoever runs Janus to add it.", it: "Il tuo indirizzo email non è tra quelli ammessi. Chiedi a chi amministra Janus di aggiungerlo." },
  "auth.rateTitle": { en: "Too many attempts", it: "Troppi tentativi" },
  "auth.rateText": { en: ["Wait {n} second, then try again.", "Wait {n} seconds, then try again."], it: ["Aspetta {n} secondo, poi riprova.", "Aspetta {n} secondi, poi riprova."] },
  "auth.unavailableTitle": { en: "Sign-in is not available right now", it: "L'accesso non è disponibile in questo momento" },
  "auth.unavailableText": { en: "Janus or its database does not answer. Try again shortly.", it: "Janus o il suo database non risponde. Riprova tra poco." },
  "auth.providerDownRetry": { en: "Try again later, or sign in with username and password.", it: "Riprova più tardi, oppure entra con nome utente e password." },

  "auth.setup": { en: "Set up Janus", it: "Prima configurazione" },
  "auth.setupTitle": { en: "Create the administrator", it: "Crea l'amministratore" },
  "auth.setupLead": { en: "Janus has no users yet. The first one can do everything; add the others later in Settings.", it: "Janus non ha ancora utenti. Il primo può fare tutto; gli altri li aggiungi dopo in Impostazioni." },
  "auth.usernameHint": { en: "3–30 characters: letters, digits, _ and .", it: "3–30 caratteri: lettere, cifre, _ e ." },
  "auth.passwordHint": { en: "At least {n} characters.", it: "Almeno {n} caratteri." },
  "auth.passwordMissing": { en: ["{n} more character.", "{n} more characters."], it: ["Ancora {n} carattere.", "Ancora {n} caratteri."] },
  "auth.passwordOk": { en: "Long enough.", it: "Lunghezza sufficiente." },
  "auth.repeat": { en: "Repeat the password", it: "Ripeti la password" },
  "auth.repeatMissing": { en: "Repeat the password.", it: "Ripeti la password." },
  "auth.repeatDifferent": { en: "The two passwords are different.", it: "Le due password sono diverse." },
  "auth.createAdmin": { en: "Create administrator", it: "Crea amministratore" },
  "auth.setupProvider": { en: "The first allowed account that signs in with a provider becomes administrator.", it: "Il primo account ammesso che entra con un provider diventa amministratore." },
  "auth.serverTitle": { en: "Administrator not created", it: "Amministratore non creato" },
  "auth.serverText": { en: "Check the server log and try again.", it: "Controlla il log del server e riprova." },
} as const satisfies Catalog;
