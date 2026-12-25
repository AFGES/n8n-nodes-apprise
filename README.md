# @afges/n8n-nodes-apprise

> Nœud communautaire n8n pour envoyer des notifications (SMS Free Mobile, Google Chat…) par un serveur Apprise API.
> n8n community node that sends notifications (Free Mobile SMS, Google Chat…) through an Apprise API server.

[Français](#français) · [English](#english)

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

---

## Français

Ce nœud envoie un message à un ou plusieurs services pris en charge par [Apprise](https://github.com/caronc/apprise),
par un serveur [Apprise API](https://github.com/caronc/apprise-api) auto-hébergé. Le serveur n'a rien à stocker : les
destinations sont dans les identifiants n8n.

### Installation

Dans n8n : **Settings → Community Nodes → Install**, puis saisissez le nom du paquet :

```
@afges/n8n-nodes-apprise
```

### Identifiants

Créez des identifiants **Apprise API** :

- **Server URL** : adresse du serveur Apprise API, sans `/notify` (ex. : `http://apprise:8000`) ;
- **Destination URLs** : une ou plusieurs [URL Apprise](https://github.com/caronc/apprise/wiki), séparées par des virgules
  ou des espaces. Une virgule dans une URL s'écrit `%2C`.

Le test des identifiants vérifie le serveur et la forme des URL. Il n'envoie rien : une clé erronée n'apparaît qu'au
premier envoi.

#### SMS avec Free Mobile

1. Dans l'Espace Abonné Free Mobile, activez l'option **Notifications par SMS** et copiez la clé.
2. Destination : `freemobile://<identifiant>@<clé>`

Free Mobile n'envoie qu'à la ligne à laquelle appartient la clé : il faut une clé par personne.

### Champs

| Champ  | Valeurs                                             |
| ------ | --------------------------------------------------- |
| Title  | Facultatif                                          |
| Body   | Le message, obligatoire                             |
| Type   | `info` (défaut), `success`, `warning`, `failure`    |
| Format | Format du message : `text` (défaut), Markdown, HTML |

Le nœud essaie toutes les destinations, puis l'élément échoue si l'une d'elles a échoué. Relancer un élément en échec
envoie de nouveau le message à **toutes** les destinations, y compris celles qui l'ont déjà reçu.

---

## English

This node sends a message to one or more services supported by [Apprise](https://github.com/caronc/apprise), through a
self-hosted [Apprise API](https://github.com/caronc/apprise-api) server. The server stores nothing: the destinations are
in the n8n credentials.

### Installation

In n8n: **Settings → Community Nodes → Install**, then enter the package name:

```
@afges/n8n-nodes-apprise
```

### Credentials

Create an **Apprise API** credential:

- **Server URL**: address of the Apprise API server, without `/notify` (e.g. `http://apprise:8000`)
- **Destination URLs**: one or more [Apprise URLs](https://github.com/caronc/apprise/wiki), separated by commas or spaces.
  Write a comma inside a URL as `%2C`.

The credential test checks the server and the form of the URLs. It sends nothing: a wrong key only shows on the first
send.

#### SMS with Free Mobile

1. In the Free Mobile subscriber area, turn on the **Notifications par SMS** option and copy the key.
2. Destination: `freemobile://<user>@<key>`

Free Mobile only texts the line that owns the key: each person needs their own.

### Fields

| Field  | Values                                                  |
| ------ | ------------------------------------------------------- |
| Title  | Optional                                                |
| Body   | The message, required                                   |
| Type   | `info` (default), `success`, `warning`, `failure`       |
| Format | Format of the message: `text` (default), Markdown, HTML |

The node tries every destination, then the item fails if any of them failed. Retrying a failed item sends the message
again to **every** destination, including those that already got it.

## License

[MIT](https://opensource.org/licenses/MIT)
