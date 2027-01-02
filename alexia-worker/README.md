# AlexIA — moteur de réponse libre (non déployé)
Le site reste fonctionnel avec les réponses documentaires et, sur certains navigateurs compatibles, l'IA locale. Ce Worker est une option préparée mais inactive.

## Activation
1. Ouvrir Cloudflare, se connecter, vérifier le plan Workers **Free**, sans abonnement payant. Ne pas ajouter de moyen de paiement ni changer de plan. Consulter https://developers.cloudflare.com/workers-ai/platform/pricing/ et https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/.
2. Créer un Worker avec le code worker.js et une liaison Workers AI nommée AI. Fixer la variable ALEXIA_ENABLED à true uniquement sur un compte Free confirmé. Tester une requête POST JSON depuis l'origine du site.
3. Vérifier la réponse réelle, quota, erreurs, délais et CORS. Configurer une protection anti-abus adaptée au plan gratuit si disponible. CORS seul n'est pas une authentification ni une protection anti-abus. Le quota Free doit rester une limite dure. Ne jamais activer sur un plan payant.
4. Mettre à jour la déclaration alexiaEndpoint dans index.html avec l'URL HTTPS réellement déployée. Informer les visiteurs du traitement externe *avant* envoi de question libre ; ajouter les informations de confidentialité de Cloudflare. Tester sur iPhone, Android et ordinateur, y compris les langues.
5. Le modèle ne navigue pas sur le web et ne peut pas garantir des références vérifiées. Les réponses documentaires déjà vérifiées restent prioritaires pour les questions exactes avec sources. Ne pas afficher les liens génériques comme des preuves vérifiées.

Aucune clé API dans le navigateur ou dans ce dépôt. Aucun téléchargement, compte ni abonnement supplémentaire n'a été activé par ce fichier.
