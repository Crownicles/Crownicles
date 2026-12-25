---
name: write-event-texts
description: Règles de style, de lore et de données pour écrire ou réécrire les textes d'un big event ou d'un small event de Crownicles (Lang/fr) et ses issues conditionnelles. À utiliser dès qu'on écrit, réécrit ou relit un texte d'event, une issue, un seuil de niveau, de statistique ou de karma.
---

# Écrire les textes d'un event de Crownicles

Le joueur revoit chaque event des dizaines de fois, dans n'importe quel ordre. Un bon texte reste vrai et agréable à la centième lecture. Ces règles viennent des relectures du propriétaire du jeu sur la branche `outcomerequirements` (PR #3329).

Le français (`Lang/fr`) est la référence. Depuis l'abandon de Crowdin (#5181), chaque clé ajoutée, modifiée ou supprimée en français doit l'être aussi dans les autres langues (`de`, `en`, `es`, `id`, `it`, `pt`) dans la même PR, avec les mêmes placeholders : voir `Lang/README.md`. Le workflow `Translations` le vérifie. On écrit et on fait relire d'abord le français, puis on traduit quand le texte est stable.

## Sources à lire avant d'écrire

- **La bible du lore** : dépôt `Crownicles/Tools`, `documents/crownicles-lore-proposition.md` (https://github.com/Crownicles/Tools/blob/master/documents/crownicles-lore-proposition.md).
  - Sections 0 à 7 : les règles du présent permanent (R1 à R8), les personnages et la géographie.
  - Section 13.5 : les contradictions déjà relevées.
  - Section 14 : le guide de style.
  - Annexe A, le canon des lieux : tout ce que le jeu dit de chaque lieu, les voisins et le menu des villes.
- **Les consignes de l'atelier**, dans `references/` à côté de ce fichier :
  - `brief.md` : la consigne complète donnée à un rédacteur (format de sortie, exemples, retours de relecture) ;
  - `reference.md` : les champs d'une issue, les altérations, toutes les conditions et leurs repères en production ;
  - `repasse.md` : reprendre un event déjà réécrit avant les règles actuelles ;
  - `draft-rework.md` : reprendre le brouillon d'un contributeur ;
  - `balance.md` : l'équilibre des events pour vingt profils types de la production, ses bornes et comment rafraîchir les données ;
  - `conditions.md` : les règles des issues qui dépendent d'une condition particulière (niveau, familier, cuisine, matériaux, équipement, argent, badges, combats, traces) ;
  - `journal.md` : le journal des retours du propriétaire et les premiers exemples relevés en relecture.

## Style

### Les règles

- **Pas de discours direct.** Pas de guillemets « » ou " ", pas de « dit-il », pas de réplique entre apostrophes. Les paroles passent au style indirect : *Elle vous déconseille le sentier principal.*
- **Mots simples et courants.**
  - Pas de vocabulaire rare pour faire « médiéval » : pavoisé, poterne, échauguette, oriflamme, mâchicoulis…
  - Un mot que personne n'emploie sonne « IA ».
  - Pas de chose que le joueur ne se représente pas, même si elle existe : *un pont de neige* (qu'on trouve en haute montagne) est devenu *un gros rocher tombé de plus haut, coincé entre les deux bords* (le propriétaire, event 21).
  - Pas de jargon juridique ou administratif d'aujourd'hui : *outrage à un agent public* sonne comme un tribunal moderne, et l'outrage, ce sont des insultes, pas des coups.
- **Pas d'expression inventée.** Une image doit exister en français. Sinon, on dit les choses simplement.
- **Phrases courtes, une action par phrase**, pronoms sans ambiguïté. Relis à voix haute : si on bute, on réécrit.
- **Deux phrases courtes qui forment une seule idée se lient** par deux-points ou par *et*. Une phrase par action, oui, mais pas une phrase par fragment. Event 3 : *Vous repérez un éclat de métal dans le sable. C'est la clef.* devient *… un éclat de métal dans le sable : c'est la clef.* ; *La clef est dessous. Le cadenas s'ouvre…* devient *La clef est dessous, et le cadenas s'ouvre…*.
- **Pas de mot ou de tournure qui fait hésiter.**
  - Évite les mots à double sens : *régimes* se lit d'abord comme une diète, écris *bananes*.
  - Un mot d'architecture garde son sens : un *auvent* est accroché à une façade. Event 34 : *un auvent de palmes* dont on faisait le tour est devenu *un abri au toit de palmes* (le propriétaire).
  - Un mot qui a déjà un sens dans l'event ne se reprend pas dans un autre. Event 20 : on emmène le joueur *au poste* de la garde, donc *libérer un poste de chef* se lisait d'abord comme vider le poste de garde ; *libérer la place de son sergent* ne laisse pas de doute.
  - Évite les mesures à l'ancienne qui se lisent au pied de la lettre : *vous soulevez la poutre de quelques doigts* fait imaginer la poutre levée du bout des doigts ; écris *vous parvenez à soulever un peu la poutre*.
  - Une expression figée se lit au pied de la lettre quand son sujet est un objet concret de la scène : *Ce chantier ne vous regarde pas* fait imaginer un chantier qui a des yeux ; écris *ne vous concerne pas*. Avec un sujet abstrait (*Ces histoires ne vous regardent pas*), l'expression passe.
  - L'article défini désigne une chose déjà présentée : *une boussole censée mener au trésor* suppose un trésor connu ; écris *à un trésor* (event 24, GabrieLre).
  - De même, un animal commun et nombreux qu'on n'a pas présenté prend l'article indéfini : *vous dérangez des guêpes qui se gavaient des pommes tombées*, pas *les guêpes*, qui supposerait des guêpes précises (event 22).
  - Évite les négations alambiquées comme *sans que vous ayez vu*.
  - Un nom de relation se rattache à quelqu'un : *ses compagnons*, *l'un de ses compagnons*. Seul, *le compagnon* fait chercher de qui il est le compagnon : écris *l'homme*, *la femme* ou le nom du groupe. Event 28 : *Le compagnon soupire* est devenu *L'homme soupire*, et *remettre les planches en place avec les compagnons*, *avec les Annonciateurs*. Le validateur avertit d'un *compagnon* seul.
  - Un verbe d'effort suit l'effort : on *souffle un moment* après une course, une escalade ou une bagarre ; après une marche, on *se repose un moment* (event 25).
  - Deux actions coordonnées gardent leur nature. *Vous passez un long moment à retourner les corps et à porter deux blessés* met sur le même plan une tâche qui dure et deux trajets ; *à retourner les corps et portez deux blessés* laisse la tâche durer et place les deux trajets entre-temps (event 25).
- **Des réactions plausibles.** Si une scène ne sert qu'à justifier un gain, simplifie-la. Event 20 : un sifflet sans siffleur faisait fuir le garde, puis le joueur cherchait longuement dans la foule la femme qu'il venait de sauver, pour qu'elle le remercie de quelques pièces. Une femme qu'on vient de brutaliser rentre chez elle, et le joueur n'a aucune raison de la poursuivre : l'issue est devenue neutre, chacun part de son côté, et le joueur ne gagne que du karma.
  - Une poursuite ne finit pas en discussion posée. Event 22 : le fermier furieux qui rattrape son voleur sur la route *discutait un moment* du dédommagement ; c'est le joueur qui *lui rend ses pommes et rajoute quelques pièces*, sans temps perdu.
  - Personne ne suit une scène qui ne le concerne plus. Event 20 : après la victoire, le sergent remerciait le joueur *au poste*, où la femme l'avait suivi pour lui offrir un objet ; c'est devenu une patrouille attirée par le bruit du combat, dont le sergent remercie le joueur sur place.
  - Un vaincu lâche son arme ; il ne la tend pas à celui qui vient de le battre.
  - Un personnage ne réagit qu'à ce qu'il remarque. Event 20 : un garde occupé à dépouiller une femme ne voit pas un joueur qui bombe le torse à cinq mètres ; le joueur s'approche et lui ordonne de la lâcher.
- **La physique tient.** Les tailles, les poids, les forces et les durées doivent rester vraisemblables, et la solution doit être à la mesure du problème. Un obstacle hors norme ne se règle pas avec des gestes ordinaires ; un obstacle ordinaire n'appelle pas d'exploit. Demande-toi aussi quelle est la solution évidente (passer par-dessus, creuser, faire le tour) : si elle marcherait mieux que les choix proposés, l'intro doit dire pourquoi elle est impossible. Event 1 : un chêne au tronc de *deux mètres de diamètre*, qu'on *coupait* sans outil et dont on *cassait les branches*, sortait le lecteur du jeu. C'est devenu un grand chêne dont la ramure forme un mur de branches brisées *trop haut et trop serré pour passer par-dessus*, et le choix *Dégager le passage* ouvre une brèche dans les branches.
- **Montrer la condition, ne pas la nommer.**
  - Pas de *Votre agilité vous permet de…*, de *votre réputation*, de *votre aura*, de *votre air mal famé*, de *vous n'êtes pas assez menaçant* (event 20 : *il garde l'argent en vous toisant*).
  - Un joueur rapide rattrape le voleur ; un joueur au karma bas est reconnu, et on se méfie de lui ou on le recrute. Event 20 : *le garde reconnaît votre air mal famé* est devenu *le garde vous reconnaît*, puis il le recrute pour un sale travail.
  - Celui qui reconnaît le joueur dit ce qu'il a entendu. *Il a entendu parler de vous*, seul ou suivi de *et pas en bien*, reste vague, comme *on lui a dit du bien de vous*, devenu un tic des réécritures ; event 20 : *il a entendu parler de votre hargne* ; event 24 : *on lui a vanté votre bonté*. Le validateur avertit de ces formules.
  - Un seul signe suffit. Empiler les marques de la condition alourdit la phrase. Event 8, vitesse forte : *vous vous rattrapez aussitôt à une branche basse. Vous repartez sans ralentir* est devenu *vous vous rattrapez immédiatement à une branche basse, et vous passez le col d'un bon pas* (le propriétaire).
  - La condition change la façon dont le joueur s'en sort, jamais la logique de la scène. Event 69 : le Mage mystique reconnaissait la poudre qui fait dormir, puis en respirait une pincée de lui-même ; il la reconnaît maintenant à temps et retient son souffle quand Donia la lui souffle au visage. Un profil compétent se protège mieux, il ne se jette pas dans le piège qu'il a vu (le propriétaire).
- **Registre sobre.**
  - Pas de *héros de légende*, de *gratitude éternelle*, de *noble quête*.
  - Un « ! » au plus par texte. Pas de points de suspension en fin d'introduction.
  - Au milieu d'une issue, des points de suspension peuvent ménager une chute : *Vous restez un moment étourdi et… aucune grande idée ne vous vient, seulement une bosse* (event 22).
- **Pas de morale finale** (*Après tout, la mort fait partie du cycle naturel*).
- **Des enchaînements logiques.** Chaque phrase découle de la précédente.
- **Le joueur sait où il finit.** Après une traversée, une chute ou une fuite, le texte dit où le joueur se retrouve : *l'autre rive*, *la rive que vous veniez de quitter*, *hors du trou*. Event 12 : *vous vous hissez de l'autre côté* (du trou, ou de la rivière ?) et *vous regagnez la berge* (laquelle ?) laissaient deviner si le joueur avait traversé. *De l'autre côté* suffit quand l'obstacle est unique et nommé juste avant (un tronc en travers du chemin).
- **Pas de détail parasite.** Une phrase qui n'a ni cause dans ce qui précède ni conséquence dans ce qui suit se supprime. Event 71 : après un repas et une bonne nuit, *Au réveil, vous secouez un scorpion hors de votre botte* tombait de nulle part. Une phrase qui constate ce que la précédente vient de montrer se supprime aussi : event 20, *quelques pièces manquent* après un garde qui fouille votre bourse. De même, deux tournures qui disent la même chose dans une phrase : event 21, *un gouffre qui fend la montagne à perte de vue, et dont on ne voit pas le fond* disait deux fois qu'on n'en voit pas le bout ; c'est devenu *un gouffre dont on ne voit pas le fond* (le propriétaire).
- **Pas d'évidence.** Le texte ne dit pas ce que tout le monde sait : il montre ce qui compte pour la scène. Event 29 : *En contrebas, la mer scintille, mais son eau est salée* prenait le joueur pour un enfant ; *En contrebas, la mer scintille, et votre gourde est vide depuis longtemps* dit la même chose par la situation (le propriétaire).
- **L'intro fixe l'état des choses, et aucune issue ne le contredit.** Ce que l'intro dit d'un objet, d'un lieu ou d'un personnage (son âge, son état, depuis quand il est là) vaut pour toutes les issues. Relis chaque issue en te demandant si elle reste vraie avec l'intro. Event 3 : le coffret est à demi enfoui dans le sable, ses ferrures sont rouillées, il est donc là depuis longtemps. Une issue où l'on craint que son propriétaire le cherche, ou où il est tombé de la charrette d'un marchand le matin même, ne tient pas. Le marchand reconnaît plutôt les ferrures de l'échoppe en ruine de son père.
  - L'intro fixe aussi l'humeur des personnages : chaque issue part de cette humeur et montre ce qui la fait changer. Event 15 : les hommes se taisent et jaugent le joueur, puis *Les marchands vous font bon accueil* sans transition. C'est devenu *D'abord méfiants, les marchands se détendent quand vous demandez à voir leurs armes*.
  - L'intro fixe aussi l'endroit où se tient le joueur. Event 13 : l'intro lui faisait passer les portes de Claire de Ville, et une issue de *Repartir* lui faisait faire le tour de la ville par l'extérieur des murailles. Il arrive maintenant aux portes, ce qui laisse ouverts tous les choix.
  - L'intro fixe aussi la distance et le rythme. Event 31 : le chevalier débouche au galop du virage que le joueur vient de passer, donc il est sur lui en quelques secondes. Le joueur ne *tend* pas *l'oreille* vers un galop qu'il a déjà vu, et un joueur vif se range *bien avant* que le chevalier n'arrive sur lui, pas *juste avant*.
  - Une raison donnée par un personnage tient avec ce que l'intro montre. Event 22 : le fermier refusait de vendre parce que *toute sa récolte est déjà vendue*, alors que l'intro montre un pommier qui ploie sous les pommes ; il ajoute maintenant qu'*il garde le reste pour son cidre*.
  - Faux : *Malgré vos efforts conjugués, le courant emporte la ligne. Le pêcheur vous remercie chaleureusement pour votre tentative et partage quelques pièces.* Le gain tombe comme un cheveu sur la soupe.
  - Juste : *Le poisson casse la ligne. Le pêcheur hausse les épaules, vous remercie quand même et vous glisse quelques pièces pour votre peine.*
- **Des sentiments à la mesure du résultat.** Si le joueur n'a servi à rien, il n'est pas *heureux d'avoir tenté d'aider* : *Vous repartez avec un léger sourire.* suffit.
- **Une émotion forte suit le profil.** La peur, la panique ou l'émerveillement naïf d'une issue sans condition valent pour tous les joueurs, vétérans compris. Un vétéran ne recule pas livide devant une fausse embuscade : réserve la réaction forte aux joueurs faibles et gradue-la (event 23, la fausse attaque des comédiens : le joueur faible recule, effrayé ; le joueur moyen ramasse une pierre pour aider la victime ; le vétéran reconnaît une scène répétée et applaudit le premier) (le propriétaire).
- **Le verbe décrit ce qu'on voit.** Pas de personnification gratuite : la terre fraîche *montre* que l'arbre est tombé récemment, elle ne le *dit* pas. Un pont ou une arche n'*enjambe* pas un gouffre, faute de jambes : il *relie les deux bords* (le propriétaire, event 21). Le validateur avertit de ce verbe.
- **Une réaction a sa raison.** Un mot avant l'action suffit à la motiver : *Agacé, le chien vous mord* ; *Méfiants, ses hommes fouillent votre sac*. Event 20 : la patrouille qui arrête le joueur *ne voit qu'une chose : quelqu'un qui frappe un garde* sonnait niais ; *vous venez de frapper l'un des siens* dit pourquoi elle prend le parti du garde. La raison doit aussi tenir : un escroc empoche l'argent qu'on lui tend. Event 20 : le garde refusait que le joueur paie la taxe à la place de la femme, car *accepter devant tout le monde, ce serait avouer qu'elle n'existe pas* ; c'est devenu un joueur qui exige un reçu, que le garde ne peut pas signer.
- **Un mot de contraste quand l'issue bascule** : *Votre radeau flotte bien, mais à mi-parcours, le courant le disloque.* ; *Des brigands surgissent, mais ils le regrettent vite.*
- **La réaction suit la condition.** Un chien intimidé par votre familier s'éloigne *en hâte*, pas *sans hâte*.
- **Pas de répétition en cascade.** *Puis d'autres histoires, puis d'autres encore* : une de trop. Deux *puis* au plus par phrase, et pas plus de deux *et* : au-delà, coupe la phrase ou mets un deux-points devant la conséquence. Event 20 : *La femme confirme votre récit et récupère sa bourse, et leur collègue part au poste* est devenu *Votre parole fait foi : ils maîtrisent aussitôt leur collègue et rendent la bourse à la femme.* (GabrieLre).
  - Un même mot ne revient pas d'une phrase à l'autre quand un synonyme ou un pronom fait l'affaire, et jamais trois fois dans une issue. Event 28 : *on vous confie la pancarte […] on ne gagne pas la Couronne en brandissant des pancartes. Vous rendez la pancarte* est devenu *en brandissant des écriteaux* ; *coupez à travers les roseaux. Mais tous les roseaux se ressemblent*, *à travers les marais*. Le validateur avertit d'un mot répété trois fois.
  - Une incise longue au milieu d'une phrase qui en a déjà se met entre tirets demi-cadratins plutôt qu'entre virgules en cascade : *de courir vers le Mont Célestrum – le seul endroit qu'un Colosse n'atteindra pas – puis remonte sur la butte* (event 28).
- **L'humour de l'original se garde**, et une chute qui brise le quatrième mur est bienvenue : l'issue qui s'ouvre sur *Mais pourquoi avoir fait cela ?* après avoir poussé le pêcheur.
- **Varier le ton.** Un event où toutes les issues ont la même couleur (morsures, blessures, pièces trouvées) devient lisse. Glisse une ou deux issues mignonnes et une ou deux drôles parmi les autres, sans en faire le cas général. Event 2, le chien des ruines : il y avait surtout des morsures ; on y a ajouté des chiots coincés sous une planche, le chien qui s'endort sur vos pieds, celui qui vous arrache le bâton brandi pour le faire fuir et part jouer avec, et celui qui file avec votre repas. Le comique naît d'une réaction naturelle de l'animal, pas d'un geste bizarre du joueur (gronder à quatre pattes comme un chien était trop gratuit).
- **Un brin d'absurde va bien au jeu**, surtout dans les issues rares : le requin qui se glisse dans le lac pour aider le pêcheur et vide d'un coup l'eau et le pique-nique (event 10). La situation reste logique, c'est la conséquence qui surprend.
  - Une vision tient en une petite histoire complète, avec son retournement et un pied dans le réel. Event 46, cité en modèle par le propriétaire : *La chanson vous emmène en mer avec un seul matelot : votre amour. Sur une île déserte, une croix marque un trésor. Par cupidité, vous repartez avec le coffre et sans le matelot. Au réveil, l'or s'est envolé avec la chanson, mais vous tenez un objet bien réel.* Quatre phrases, une tentation, une faute, une chute, et la récompense du jeu expliquée par la chute.
  - Une issue réservée à un familier mérite un vrai gag, que seul cet animal peut faire et qui joue avec la scène, pas un accident que n'importe quel animal causerait. Event 18 : un gorille qui se grattait le dos contre un mur et faisait tomber une pierre est devenu un gorille qui reprend la construction du mur inachevé, pierre après pierre, devant des passants qui demandent si le chantier a repris (validé par le propriétaire).
  - Une issue drôle qui tient debout se garde, même si elle force un peu le trait : la vraisemblance ne doit pas tout aplatir. Event 18 : le castor qui *s'attaque à une pile de poutres tombées* et laisse *quelques bons morceaux empilés à ses pieds* avait été remplacé par un castor plus réaliste qui découvre du bois sous une bâche ; le propriétaire a fait rétablir le premier, plus drôle. De même, l'oiseau qui rapporte *un petit objet brillant* reste, même si le jeu peut afficher une paire de skis : le décalage fait rire.
- **Une tournure naturelle.** *Les familles accourues* sonne bizarre ; *les familles venues voir l'incident* se lit sans buter. De même, *le sentier bute sur un gouffre* (event 21) devient *le sentier s'arrête au bord d'un gouffre*.
  - On paie ce qui a un prix : *vous payez la casse au prix fort*, pas *la branche* (event 22).
  - Après *avant que*, mets le *ne* explétif, que les relecteurs préfèrent à l'oreille : *avant que le fermier ne se retourne* (events 22 et 25). Le validateur l'avertit.
- **On ne lit pas dans la tête d'un animal.** Le narrateur interprète ce qu'il voit : *Il semble vouloir que vous le suiviez*, pas *Il veut que vous le suiviez*.
- **Le narrateur ne sait que ce que le joueur voit ou apprend.** Ce qui s'est passé avant son arrivée se montre par un indice ou passe par un personnage, sinon c'est une supposition (*sans doute*, *a dû*, *semble*). Event 18 : *le dernier plancher, où plus personne ne grimpe depuis le départ des ouvriers* : comment le sait-il ? Écris *La poussière y est épaisse, sans une trace de pas : personne n'est monté jusqu'ici depuis longtemps*. De même, des mercenaires *se plaignent* de ne plus être payés (event 47), et les villageois *répondent* que la rumeur court depuis des années (event 63).
- **Un geste suit la blessure, et les mains doivent être libres pour le faire.** On souffle sur ses doigts pour refroidir une brûlure ou réchauffer des mains gelées, pas sur une piqûre de guêpe ni sur des paumes écorchées, et pas en descendant d'un échafaudage, quand on a besoin de ses mains pour se tenir. On se tient l'épaule qu'une pierre a entaillée, pas le bras. Un geste plaqué en fin d'issue pour faire vivant se voit tout de suite : décris plutôt l'état (*la main rouge et enflée*, *les paumes pleines d'échardes*). Le validateur avertit quand le joueur souffle sur ses mains sans brûlure ni froid.
- **Un familier fait un geste naturel pour son espèce, et on le voit.** Pas de formulation qui laisse imaginer une scène impossible. Event 71 : *votre scorpion se glisse sous le bol de Xirtex* ne se représente pas ; *votre scorpion grimpe sur la natte et s'approche du plat* se voit tout de suite. Event 18 : un singe qui *bondit de perche en perche* sur un échafaudage ne se voit pas, car les perches sont des poteaux debout ; il *se hisse d'un plancher à l'autre*. La réaction du personnage suit ce geste.
- **Pas de montant dans le texte.** Le jeu affiche les pièces, les points de vie et le temps perdu : *une bourse*, *une poignée de pièces*.
  - **Le mot suit le montant.** *Une bourse bien garnie*, *pleine* ou *lourde* promet plus que le gain courant (médiane 150 pièces, premier quart au-delà de 220) ; en dessous, c'est *quelques pièces* ou *une poignée*. Event 25 : *Sa ceinture était bien garnie : il laisse tomber une bourse pleine de pièces* pour 75 pièces après un combat est devenu *Il jette quelques pièces à vos pieds pour que vous le laissiez partir*.
- **Typographie.**
  - Apostrophe droite `'`, pas de tiret cadratin `—` : une incise se met entre tirets demi-cadratins ` – `.
  - Une espace avant `: ; ! ?`.
  - On vouvoie le joueur.
  - Garde tels quels les placeholders : `{{...}}`, `{emote:...}`, `$t(...)`.

## Structure d'un event

- **Introduction : 200 à 300 caractères.**
  - Elle nomme le lieu du jeu où l'event se déclenche et donne un ou deux détails concrets tirés de son canon, puis l'accroche.
  - Une apposition sans article décrit le lieu : *Au Croisement des Destins, grand carrefour à l'ouest du Mont Célestrum,* se lit comme une description ; *le grand carrefour* se lit comme un rappel adressé au joueur qui l'aurait oublié (event 25).
  - Elle peut aller jusqu'à 400 caractères quand elle pose ce que les choix utilisent : qui est le personnage, ce qu'il veut, ce que le joueur en pense.
  - Couper ces éléments pour gagner de la place appauvrit l'event. C'est arrivé avec Donia (event 69), dont on avait perdu le doute du joueur, et avec Parziter (event 76), qui avait perdu son *a besoin d'aide*.
  - Pas de « Vous voyez » en ouverture.
- **Issue : une petite scène qui se tient**, avec ce que fait le joueur, ce qui se passe et la conséquence. Le décor se limite à ce qui sert l'action, avec un détail concret au plus.
- **Une péripétie par issue, et un comportement plausible.** Une issue raconte une chose qui arrive, pas une suite de faits empilés en phrases sèches. Le personnage agit comme agirait quelqu'un de sensé : on ne laisse pas son sac pour aller voir d'où viennent des bruits suspects. Event 1, sans réponse : *Vous montez un campement au pied du chêne. Très vite, des bruits suspects viennent des fourrés. Vous allez voir, sans rien trouver. À votre retour, votre sac a été fouillé* enchaînait quatre faits, dont un geste absurde. C'est devenu une seule scène : le joueur hésite devant l'arbre, s'assied sur une racine, s'assoupit, et se réveille la bourse allégée.
- **Visualise la scène avant d'écrire, puis joue chaque issue dedans.** Avant la première issue, fixe l'espace que pose l'intro : dedans ou dehors, où se tient chaque personnage et le joueur, ce qui est à portée de main, ce que chacun voit et entend. Note-le en tête des `notes` (*Scène : …*). Puis relis chaque issue en te la représentant dans cet espace : un personnage ne passe pas de dehors à dedans sans le dire, une pièce que l'intro n'a pas montrée n'apparaît pas, un geste se fait depuis l'endroit où l'on se tient. Si la scène ne tient pas, corrige l'intro ou l'issue jusqu'à ce que tout se tienne.
  - Un personnage absent de l'intro entre dans la scène : on voit d'où il sort et par où il repart. Un inconnu *assis sur un muret, qui paraît attendre* le chevalier de l'event 31 tombait de nulle part.
  - Il a aussi une raison d'être là, tirée de la scène plutôt que du besoin de l'issue. Event 32 : une *compagne de route* qui cherchait le blessé arrivait juste à son appel, alors que l'intro le dit perdu seul depuis des jours ; c'est devenu un chasseur qui suivait les traces du sanglier qui l'a chargé.
  - Relis chaque détail de l'intro contre toutes les issues, un détail à la fois. L'attitude des personnages en fait partie : des passants qui détournent le regard d'une femme qu'on dépouille ne crient pas à la patrouille pour un voyageur qui trébuche (event 20, GabrieLre). Event 15 : *ils se taisent* contredisait *Les hommes sont absorbés par leur discussion*, et *la caisse est restée entrouverte* contredisait *vous ouvrez la caisse*. La première correction n'avait traité que l'issue signalée. Quand on corrige une incohérence, on cherche le même détail dans tout l'event.
  - Pense en trois dimensions : comment le joueur entre (une clôture, une porte, un mur à franchir), ce qui est en hauteur et ce qui est au sol, d'où tombe ce qui tombe. Event 18 : l'intro montrait les registres *par une brèche*, puis les issues mettaient le joueur sur l'échafaudage et dans la cabane sans qu'il soit entré ; un pan de palissade tombé sur les pavés ouvre maintenant le chantier. Des murs montés à mi-hauteur n'ont pas de charpente : une poutre *effondrée* ne peut venir que de l'échafaudage. Des registres laissés sur une table en plein air auraient fondu sous la pluie : ils sont dans une cabane.
- **Une réaction de réputation vient de quelqu'un qui a une raison d'être là.** Le karma se montre par un personnage qui vous reconnaît, mais ce personnage fait quelque chose sur place et protège ce qui est à lui. Event 18 : un habitant suivait le joueur au bout de la rue pour qu'il ne touche à rien d'un chantier abandonné qui ne lui appartient pas ; c'est devenu une poissonnière qui vend sa pêche au coin de la ruelle, cache sa recette et appelle ses voisins. Même chose pour la conclusion qu'il tire : un voisin qui reconnaît un voleur le croit en train de piller, pas *envoyé par les créanciers*.
  - Le personnage n'annonce pas ce qu'on lui a dit du joueur : le narrateur le glisse en passant, et le personnage agit. Event 22 : *Le fermier vous reconnaît et vous crie qu'on l'a averti de vos larcins* est devenu *Le fermier vous reconnaît et, averti de vos larcins, vous crie de vous éloigner de son verger*. Le validateur avertit de la tournure.
  - Event 14 : l'intro montrait le forgeron *devant la porte*, dehors, mais les issues installaient le joueur *dans l'atelier, près de la forge*, et la chauve-souris s'y envolait. L'intro ouvre maintenant la porte sur une forge à l'intérieur de la maison. Le forgeron qui lançait une gourde au joueur depuis son enclume sort désormais le rejoindre sur le seuil.
- **Chaque issue se lit seule.** Le joueur ne voit qu'une issue, jamais les autres : chacune repart de l'intro et du choix, et pose elle-même ce qu'elle utilise. Écrites à la suite, les issues ont tendance à s'appuyer les unes sur les autres et à s'expliquer de moins en moins. Event 3, *Forcer le cadenas* : l'issue 0 trouve une pierre, l'issue 2 commençait par *La pierre ripe* (quelle pierre ?), et l'issue 4 par *Le vacarme attire les marchands* (quel vacarme ?), sans dire que le joueur frappe. Relis chaque issue juste après l'intro et le libellé, comme si c'était la seule. Event 24 : seule la première issue des jeux expliquait le lancer d'anneaux, et les suivantes parlaient du goulot ou des anneaux sans les présenter ; chacune présente maintenant le jeu, avec ses propres mots pour ne pas toutes commencer pareil (GabrieLre). Elle ne présente que ce qu'elle utilise : au stand de lancer de couteaux, le joueur s'entaille la paume avant de lancer, et la cible de bois n'avait rien à faire dans l'issue.
- **La longueur d'une issue suit ce qu'elle a à raconter.** Beaucoup d'issues font entre 150 et 280 caractères, mais c'est un constat, pas une cible.
  - Une issue sans histoire peut tenir en une ou deux phrases (80 à 150 caractères) : passer son chemin, un refus accepté, une chute comique qui fait mouche.
  - Une issue qui enchaîne une cause, un retournement et une conséquence, ou qui fait vivre un personnage nommé, peut aller jusqu'à 400 caractères.
  - N'allonge pas une issue courte avec du décor ou un sentiment. Ne coupe pas ce qui rend une scène compréhensible.
  - Des longueurs variées se lisent mieux qu'une série d'issues taillées sur le même gabarit. Dans les 27 premiers events réécrits, 99 % des issues faisaient entre 150 et 280 caractères : c'est ce qu'on veut éviter.
- **L'issue rend le choix lisible.** Le libellé est court, donc la première phrase de l'issue rappelle ce que fait le joueur quand ce n'est pas évident : *Par méfiance, vous partez dans la direction opposée et contournez le Bois Hurlant par l'est.* Une chute comique peut tenir lieu de rappel.
- **Choix : un libellé court**, avec un verbe à l'infinitif.
  - Raccourcir un libellé ne doit pas cacher ce que font ses issues. Event 71 : *Accepter et profiter de la nuit pour lui dérober ses biens* était devenu *Le suivre pour le voler*, alors que dans quatre issues sur sept le joueur assommait l'ermite d'un coup de pierre. Le joueur ne fait que ce qu'il a choisi : si le libellé dit *voler*, les issues racontent un vol ; un coup reste une issue minoritaire, portée par une condition, ou le libellé l'annonce.
  - Une issue qui contredit son libellé ne se sauve pas en lui créant un choix sur mesure. Event 69 : dans cinq des sept issues de *Refuser sa proposition*, le joueur se moquait de Donia, alors que l'intro dit qu'il vaut mieux ne pas la vexer, et le refus prudent finissait en coups de bâton une fois sur deux. Les moqueries de l'original déplacées dans un choix *Lui dire que les fées n'existent pas* restaient du cassé (le propriétaire). Elles ont été jetées : le refus ne raconte plus qu'un refus poli, avec des réactions à sa mesure, comme un familier qui éternue dans la sacoche de poudres ou un conseil donné au débutant.
  - Il finit par un point, comme une phrase.
  - Il dit l'action, sans détail : les détails vont dans l'issue. *Prêter main-forte au pêcheur en difficulté* devient *Aider le pêcheur* ; *Chercher un chemin pour contourner l'obstacle* devient *Contourner l'obstacle*.
  - Il annonce la réussite visée, pas une tentative : *Faire fuir le chien*, pas *Essayer de faire fuir le chien*. C'est l'issue qui dit si ça marche.
  - Pas de « quand même » ni de jugement sur le choix : *Rester sur le sentier principal*, pas *Traverser quand même par le sentier principal*.
- **Ne pas déplacer un event.** Garde le déclencheur de `develop`. L'event 10 avait glissé du Lac Mirage à la Rivière Vacarme, qui avait déjà deux events au bord de l'eau.
  - La date et la fréquence d'un event daté (`date`, `oncePer` du déclencheur) changent seulement à la demande du propriétaire. Event 30 : la fête du duc Benatis passe des derniers jours de février à tout le mois, toujours une fois par an et par joueur (`oncePer` `year` compte l'année civile de sa dernière fois). Le validateur refuse un changement de lieu (`mapId`, `mapAttributes`) et avertit d'un changement de date, de niveau ou de fréquence.
- **Ne pas copier un autre event.** Quand deux events se ressemblent, leurs choix doivent différer. L'arbre tombé de la Forêt Du Vieillard (event 1) reprenait les choix de celui du Chemin aux Loups (event 55) ; on y a remplacé « escalader » par « rebrousser chemin ».
- **Fidélité à l'original.**
  - Même situation, mêmes personnages, même humour, mêmes possibilités.
  - Un détail illogique se corrige en gardant l'idée. Par exemple, le renard mort qui se relève pour mordre devient un spasme qui fait reculer le joueur contre un arbre, pour la même perte de vie.
  - **Ce qui est complètement cassé dans l'original se jette.** La fidélité vaut pour ce qui tient debout. Quand c'est l'idée même d'une issue qui ne tient pas (une scène sans queue ni tête, un retournement qui se contredit, un détail malsain), on ne la rapièce pas : on la supprime. Si le choix a besoin de l'issue, on en écrit une neuve qui garde sa mécanique.
    - Event 69 : après le vin de Donia, le joueur rêvait qu'elle devenait une sorcière qui voulait le cuire. Rapiécé deux fois, le cauchemar laissait croire que Donia en était vraiment une. Il a disparu : le joueur s'endort, et Donia est partie à son réveil.
    - Event 46 : le joueur se retrouvait attaché dans un lit, sans bras ni jambes, et Pérotin filait avec le butin tout en lui laissant le coffre principal. Ces deux visions ont été remplacées.
    - Un choix entier peut être cassé. Event 79 : avec *Demander au berger où il va*, le joueur posait la question puis partait ailleurs pour une raison inventée (*la montée ne vous tente pas*), et partir avec le berger doublait deux autres choix. Le choix est devenu *Discuter avec le berger* : le berger montre un raccourci, bavarde ou n'a pas le temps. On a gardé ce qui tenait dans l'ancienne version : son trait de caractère (il va où ses chèvres le mènent), la descente avec lui vers les prés de la rivière et les issues conditionnelles.
    - L'absurde drôle et logique se garde, lui (voir « Un brin d'absurde va bien au jeu ») : on jette ce qui n'a pas de sens, pas ce qui surprend.
  - **Quand l'original est vraiment faible, change sa prémisse plutôt que de le rapiécer.** Un event sans lien avec le lore, qui ne peut pas se répéter ou dont la situation ne tient pas, ne s'améliore pas à coups de retouches : chaque correction en révèle une autre. Garde ses possibilités et l'idée de chacune, et trouve une situation qui les porte mieux. Event 26 : une pendaison « pour propos contraires aux valeurs de l'Église », réécrite deux fois sans tenir, est devenue un spectacle où les villageois de Ville Forte rejouent pour les voyageurs la pendaison du traître de la Guerre des Héritiers. La scène revient naturellement, elle porte le lore, et s'interposer ou dénoncer les complices deviennent des façons de jouer le jeu.

## Lore

- **Pas de religion structurée.**
  - Pas de dieu qui agit, de clergé, de panthéon ni de miracle avéré.
  - Une expression ou une superstition reste possible.
  - Il y a toujours une explication possible : la Résonance, un escroc, une drogue.
- **Le merveilleux existe : on doute d'une personne, pas du monde.** La Contrée a ses nains, ses dragons, ses Colosses, ses fantômes (les Échos), et peut-être ses Faes. Seuls les dieux restent hors du monde. Un personnage peut douter que Donia soit une Fae, comme la bible (*une Fae, ou peut-être pas*), ou que la sorcière ait aggravé la fièvre du fils du seigneur. Il ne doute pas que les fées ou les sorcières existent : *les fées n'existent que dans les contes* sonne faux dans un monde où l'on croise des dragons. Event 69 : Donia ne remercie plus le joueur de *ne pas se moquer de ses croyances*, mais de lui faire confiance. Event 83 : le joueur ne se demande plus *s'il croit aux sorcières*, mais qui croire (le propriétaire).
- **Présent permanent.**
  - Pas de « plus jamais » ni de « désormais ».
  - Pas de mort d'un personnage récurrent.
  - Le joueur ne sauve pas la princesse, n'est pas adoubé et ne reçoit pas la Couronne : on reste à échelle humaine. Pas même en rêve, en chanson ou en hallucination : le joueur relit le texte à chaque passage. Pour un rêve de château, la bible offre un running gag : le roi repousse encore une fois son départ (event 69, le propriétaire).
  - L'aléatoire s'explique par un trait de caractère.
  - **Une scène qui revient doit pouvoir revenir.** Le joueur retombe sur le même event, au même endroit. Une scène qui n'arrive qu'une fois (une exécution, un incendie, la visite d'un roi) se présente comme une habitude du lieu, avec sa raison. Event 26 : une vraie pendaison à chaque passage à Ville Forte ne tenait pas ; c'est devenu un spectacle que les villageois rejouent pour les voyageurs.
- **Un terme du lore s'explique en quelques mots, et une faction agit selon ses buts.** Le joueur ne connaît pas la bible : *la Charte* seule ne lui dit rien, *la Charte, qui donne la couronne au plus méritant et non au mieux né* lui suffit. Vérifie dans la bible ce que veut chaque faction. Event 26 : un noble du Parti des Lignées, qui veut abolir la Charte, faisait pendre un paysan pour avoir parlé *contre* la Charte ; c'est l'inverse. Évite aussi les mots rares comme *séditieux*.
  - **Pas de complot plaqué sur une scène ordinaire.** Un personnage mineur garde sa taille, et la Main Grise ne tire pas les ficelles de chaque scène. Les events 31 et 83 faisaient passer un *homme aux gants gris* qui écrivait au Chevalier sans Blason et payait les témoins du procès de la sorcière ; le propriétaire a retiré ce fil (« le délire des gants gris c'est juste naze »).
- **Les îles ne bougent pas.** Les Îles Brisées sont loin au large, derrière la brume et les récifs. On en connaît trois, mais leur nombre reste ouvert (le jeu en ajoutera) : un texte ne dit jamais qu'il n'y en a que trois. Ce qui revient chaque semaine, c'est le Colosse de l'une d'elles, qui s'éveille à moitié : la Couronne y fait traverser les aventuriers pour le rendormir. Pas d'île qui dérive, qui se rapproche, qui repart, qui tombe ou qui s'écrase. Les Annonciateurs prédisent qu'un Colosse se réveillera pour de bon et traversera la mer. Event 28 : l'amulette était *censée protéger de la chute des îles*, puis *des îles le jour où l'une d'elles s'écrasera sur la côte* ; elle est *censée protéger du Colosse le jour où il traversera la mer* (le propriétaire). Le validateur avertit de ces tournures.
- **Pas de quête de la princesse ni de sa main.** Le prix du Concours est la Couronne : sous la Charte, l'Élu la reçoit quand le roi la quitte, et chaque saison le roi reporte son départ (bible, section 2). La princesse Mélisende peut apparaître (un carrosse, une rumeur, une hallucination), jamais comme un trophée, une épouse à gagner ou le but du joueur. Event 4 : le vœu *que la princesse revienne sur son refus* est devenu le vœu *de recevoir un jour la Couronne* (le propriétaire). Le validateur avertit de ces tournures.
- **Pas de passé commun inventé.** Le joueur n'a pas vécu ce que l'intro lui prête (*le paysan qui vous a un jour hébergé*), et il le relirait à chaque passage. Un lien personnel passe par une condition (karma, badge) ou par la scène elle-même.
- **Personnages nommés** : on suit leur fiche dans la bible. Un lien discret avec le lore est bienvenu s'il est naturel (le Grand Livre de Liard, la Résonance, une faction), sans en faire le sujet.
  - **La sorcière n'a pas de nom.** C'est la sorcière maladroite du small event witch : une vieille femme muette qui rate ses potions et s'attire les foudres des nobles, pas une figure tragique ni un pion politique. Le propriétaire ne veut ni nom (la bible l'appelait Margot), ni passé d'alchimiste du royaume, ni faux témoins de la Main Grise (event 83) : la bible a été corrigée. Écris *la sorcière*, puis *la vieille femme*.
  - **Un personnage récurrent n'apparaît que là où le jeu le fait apparaître.** Lis le `canBeExecuted` de son small event (`Core/src/core/smallEvents/`). Talvar (`dwarfPetFan`) ne se montre que sur les trajets qui touchent le Mont Célestrum, où il vit ; Moltiar (`badPet`) évite justement le Mont Célestrum. L'event 21 y faisait surgir Moltiar : c'est Talvar qui l'a remplacé (le propriétaire). Le validateur refuse Moltiar sur la carte 15.
  - **Un personnage que le joueur connaît déjà ne se présente plus.** Les logs (`players_small_events`, `players_level`) disent à partir de quel niveau les joueurs l'ont croisé une vingtaine de fois : Moltiar vers le niveau 80, Talvar vers le niveau 95 (mesuré le 29/11/2026). Au-delà, son nom suffit, et une condition `level` `min` porte la familiarité (*Talvar s'extasie devant votre familier, comme à chaque rencontre*) ; en deçà, on le décrit sans le nommer, avec un détail de ses small events (*un vieux nain à la barbe tressée*). Le seuil reste un choix du propriétaire, souvent plus bas que la mesure : l'event 21 nomme Talvar dès le niveau 45. Pas d'étiquette inventée comme *un nain du Célestrum* (le propriétaire, event 21).

## Canon des lieux

- **Les voisins de la carte sont les seuls lieux qu'on peut supposer proches.**
  - Ne suppose pas la destination suivante du joueur, sauf quand l'issue l'impose : avec `mapTypesDestination` (si un seul voisin a ce type), `goBackToPreviousMap` ou `mapLink`, le texte peut nommer le lieu et dit vers où le joueur part (event 8 : la descente vers la plaine mène forcément à l'Étendue, seul voisin de type plaine du Mont Célestrum). Sans destination imposée, le joueur choisit lui-même la suite : le texte ne l'envoie nulle part (le propriétaire).
  - Ne suppose pas non plus d'où il vient : il arrive par n'importe quel voisin. Une issue qui l'envoie vers un voisin ne le fait pas *redescendre tout ce qu'il avait monté* ou *rebrousser chemin* vers un lieu qui n'est peut-être pas derrière lui (sauf `goBackToPreviousMap`, voir « Rebrousser chemin »). Event 8 : *Vous renoncez au col et redescendez tout ce que vous aviez monté. Vous voilà au pied de la montagne, sur la piste de l'Étendue* ne tenait que pour le joueur monté depuis l'Étendue ; c'est devenu *Vous renoncez au col et prenez le long chemin qui descend vers la plaine de l'Étendue* (le propriétaire).
  - **Une issue qui envoie vers un voisin peut renvoyer le joueur d'où il vient.** Avec `mapTypesDestination`, le jeu tire la destination parmi tous les voisins du type, y compris celui que le joueur vient de quitter : quand un seul voisin a ce type, celui qui en arrive y retourne à coup sûr. Relis l'issue pour un joueur qui vient de ce voisin. Si elle tient encore (il retourne livrer un brigand à la garde de Claire de Ville), ne change rien. Si elle ne tient pas (on l'emmène plus loin, le chemin continue, il prend *l'autre route*), ajoute `"avoidPreviousMap": true` : le jeu retire le lieu d'où il vient des destinations, et cache l'issue au joueur qui vient de sa seule destination. Event 23 : la troupe de comédiens qui emmène le joueur jusqu'aux portes de Claire de Ville ne fait pas demi-tour pour celui qui en sort (le propriétaire). Le choix doit garder une issue pour ce joueur : le validateur et le test de couverture le vérifient.
    - Pour une issue qui remet le joueur sur sa route (on le guide hors de la forêt, un raccourci le mène au bout du chemin), mets les types de tous les voisins avec `avoidPreviousMap` : le jeu l'envoie vers le voisin d'où il ne vient pas, c'est-à-dire là où il allait. Le texte ne nomme alors pas la destination (*sur la route que vous cherchiez*, *au bout du marais*). Event 32 : les charbonniers mettaient le joueur *sur la route du Chemin du Dédale*, même celui qui en venait ; event 58 : la ramasseuse proposait un *raccourci vers la Rivière aux Crabes* à celui qui en arrivait (le propriétaire).
  - `mapTypesDestination` doit viser un type présent chez un voisin, sinon l'event plante. C'est arrivé avec le type `mo` près de Claire de Ville.
  - **Une issue qui envoie vers un voisin raconte le départ, pas l'arrivée.** Le jeu fait le trajet après l'issue (`mapTypesDestination`, `goBackToPreviousMap`) : le texte dit comment le joueur part (*vous continuez à descendre vers la Forêt Célestrum*, *il vous offre une place sur sa charrette jusqu'à Mergagnan*), pas qu'il y est déjà. Event 8 : le joueur perdu dans le brouillard *redescend jusqu'au bas de la Forêt Célestrum*, puis le jeu lui faisait encore faire les 5 h de trajet vers cette forêt (le propriétaire). Le validateur avertit d'une arrivée dans un lieu voisin racontée par une issue qui y envoie.
  - **Un voisin n'est pas forcément au pied du lieu : vérifie la carte.** L'image de la carte est dans le dépôt Tools (`generators/Ressources/map_fr.jpg`), et la durée du trajet (`Core/resources/mapLinks`) dit si un voisin est tout près ou à des heures de marche. Event 8 : l'Étendue, à 8 h du Mont Célestrum au nord-est, au-delà d'une ceinture de bois, était « tout en bas » du col ; elle s'étend maintenant *loin vers le nord, au-delà des bois* (le propriétaire).
- **Un trait par lieu, qu'on ne prête pas à un autre.** Le joueur retient chaque lieu par un trait marquant. Si deux lieux partagent le même, il les confond. Des brigands peuvent rôder un peu partout, mais chaque lieu garde sa façon d'en avoir :
  - le Bois Hurlant : des brigands terrés dans les grottes de ses collines (description du jeu ; events 11 et 13) ;
  - le Grand Axe : la route des brigands, avec leurs campements au bord du chemin (events 17 et 43) ;
  - la Forêt du Vieillard : une forêt immense où l'on se perd (description du jeu), sans brigands.
  Avant de donner un trait à un lieu, vérifie dans la description du jeu et dans le canon de la bible qu'un autre lieu ne l'a pas déjà.
- **La végétation suit le lieu.** Avant de nommer un arbre ou une plante, vérifie le biome, la description du jeu, la carte et les arbres que les autres events y ont déjà mis. Event 29 : un pin tordu, avec ses pommes de pin, sur La Dune, plage du désert que la carte borde de palmiers et où l'event 70 fait tomber des dattes ; c'est devenu un palmier penché par le vent, et les pignons des noix de coco (le propriétaire).
- **Le décor suit l'état du lieu.** Dans des ruines, pas de *salle commune* ni de *comptoir* en activité : *vers les ruines*, *les vestiges de l'écurie*.
- **Un élément du canon reste là où le canon le place, et un piège fonctionne.** Les galeries de Ville Forte s'enfoncent sous les remparts effondrés : une cave de maison qui y menait étirait le canon (event 7). Le piège qui retient le joueur doit se comprendre : une trappe « mal fermée » qui devient impossible à rouvrir ne tient pas, une vieille échelle dont les barreaux cèdent et laissent le bord hors de portée, si (le propriétaire).
- **Chaque élément du décor appartient à ce lieu et y a sa raison d'être.** Avant d'y placer un objet ou une construction, demande-toi s'il existe vraiment dans ce genre de lieu et qui l'a mis là. Event 4, sur la Route des Merveilles la nuit : des pièces brillaient *à la lueur d'un feu*, alors que les seuls feux sont ceux des marchands qui veillent, et un joueur tombait dans *la cave* d'une échoppe en ruine, alors qu'une échoppe de marché n'a pas de cave. C'est devenu *au clair de lune* et *un vieux puits à sec, à moitié comblé* (le propriétaire).
- **Villes : ne contredis pas le menu affiché juste après l'event.**
  - L'auberge porte son nom du jeu (Halte des Braves, Auberge du Seigneur…).
  - Pas de forgeron ni de boutique que la ville n'a pas. Un commerce de décor sans fonction en jeu reste possible (le bijoutier de Boug-Coton, une cuisine de rue), sans prétendre qu'il est le seul (bible, règles des villes).
  - Mernil est itinérante.
- **`forceStayInCity`** : seulement dans une ville, et quand rester est naturel. Pas après une fuite.
- **Quitter la ville : `forceLeaveCity`.** Sans `forceStayInCity` ni `forceLeaveCity`, le joueur voit le menu des destinations, qui lui propose aussi de rester en ville. Une issue où il est chassé, s'enfuit ou raccompagné aux portes le dit et pose `"forceLeaveCity": true` (ou `mapTypesDestination`, qui le fait partir aussi). Event 13 : un joueur recherché qui semait les gardes pouvait aller dormir à la Halte des Braves juste après.
- **Rebrousser chemin.** Une issue « rebrousser chemin » renvoie le joueur d'où il vient avec `"goBackToPreviousMap": true`, et le texte le dit (*vous repartez par où vous êtes venu*). Le demi-tour est impossible vers une ville ou par un lien à sens unique : l'issue doit donc aussi déclarer `mapTypesDestination` (les types des voisins), utilisé à sa place. Le choix n'est ainsi jamais masqué, contrairement au demi-tour retiré par #4844. Réserve ce texte aux lieux dont aucun voisin n'est une ville ; sinon, écris *vous repartez par la première route venue* et n'utilise que `mapTypesDestination`.

## Issues conditionnelles

### Un choix doit être prévisible

L'un des buts de la réécriture : quand le joueur clique sur un bouton, il sait à peu près ce qui va se passer, compte tenu de ce qu'il choisit et de sa situation.

- Le libellé annonce l'action, et les issues du choix en sont des variantes : aider le pêcheur donne une prise, petite ou grosse, ou un échec quand on est faible ; pas un trésor caché ni une chute sans rapport.
- Les conditions rendent le résultat plus prévisible, pas moins : un joueur fort s'attend à s'en sortir, un joueur mal famé à être reconnu. Ce que le texte raconte découle du profil, et le profil se lit dans le texte.
- Les surprises restent possibles, mais minoritaires : une issue inattendue par choix au plus, et elle doit rester liée à la situation de l'event.
- Deux issues ne racontent pas le même geste du même profil avec des suites opposées. Event 20 : à partir de 700 d'attaque, un coup qui assommait proprement le garde (un objet, du karma) côtoyait un coup qui lui brisait la mâchoire (karma -3) ; on n'a gardé que le revers, et la victoire au combat reste la bonne issue des joueurs forts.

### Une réaction à la mesure de ce que fait le joueur

**Le contre-exemple (event 75).** Le joueur décline poliment l'invitation d'un capitaine pirate qu'il n'a jamais vu. Dans la réécriture, le capitaine fait tirer au canon sur lui, et quatre issues sur cinq de ce choix étaient des boulets (trois paliers de vitesse et une armure). Quand le joueur ne répond pas, le même capitaine descend de son navire pour l'assommer. On lit ça et on se dit : pourquoi ?

1. **Disproportion.** Un refus poli ne mérite pas de l'artillerie. La réaction dépasse de loin ce que le joueur a fait.
2. **Aucune relation.** Le capitaine ne connaît pas le joueur. Une hostilité envers un inconnu n'a pas de cause.
3. **Contre l'intérêt du personnage.** Tirer au canon à côté du port de Mergagnan coûte un boulet et attire la garde, pour rien.
4. **Les paliers ont fait de l'exception la règle.** L'original avait un coup de canon parmi deux issues. En le graduant en trois paliers et une armure, la réécriture a fait du bombardement le cas normal : le choix le plus prudent est devenu le plus dangereux, à l'inverse de « Un choix doit être prévisible ».

L'original contenait déjà le canon. La fidélité garde l'idée (un coup de canon, une bouteille de rhum), pas l'incohérence.

**Avant d'écrire qu'un personnage s'en prend au joueur, réponds à trois questions :**
- Qu'a fait le joueur pour le provoquer ?
- Que sait le personnage du joueur ?
- Qu'y gagne-t-il, et que risque-t-il ?

Si l'une n'a pas de réponse dans le texte, l'issue ne tient pas.

**L'échelle de réaction d'un inconnu :**

| Ce que fait le joueur | Réaction la plus forte d'un inconnu |
|---|---|
| neutre ou poli : refuser, passer, se taire | indifférence, moquerie, un geste d'humeur (une bouteille lancée par dépit) |
| maladroit ou vexant : insister, fouiner, se moquer | refus sec, on le chasse |
| malhonnête ou menaçant : voler, pousser, provoquer | bagarre, poursuite, garde appelée |
| hostile : attaquer | violence |

- **Monter d'un cran demande une raison montrée dans le texte, portée par une condition** : un joueur au karma bas qu'on reconnaît, un joueur qui surprend un secret, un personnage déjà présenté comme ivre, fou ou hostile dans l'introduction.
- **Sans raison, change la cause du malus, pas son effet** : un accident (une salve d'adieu mal pointée), le lieu (une planche pourrie), la maladresse du joueur, un tiers qui a ses propres raisons.
- **Gradue la conséquence, jamais une prémisse douteuse.** Avant de découper une issue en paliers, vérifie que sa situation de départ est plausible pour tous les joueurs : les paliers la multiplient et en font la norme.
- **Un choix prudent reste prudent.** Refuser, décliner, passer son chemin : la majorité de ses issues se passent bien. Un malus y reste rare et vient du monde, pas d'un personnage qui surréagit. Pas de malus gratuit non plus : une perte de temps ou de vie sans condition a une cause que le joueur relie à son choix (event 14 : continuer sa route faisait perdre 20 minutes pour un détour sans raison).
- **Quand le joueur ne répond pas (`end`), son personnage fait ce qu'il veut.** Le joueur n'a rien choisi : c'est le personnage qui prend la main. On privilégie l'inaction et la rêverie (il hésite, regarde, s'assoupit, et le monde agit autour de lui), mais ce n'est pas obligatoire : il peut aussi agir librement (monter un campement, partir en chasse au trésor, se méfier d'un piège, pousser quelqu'un). Ce qu'il fait reste plausible dans la scène, et les réactions des autres restent à la mesure de ses actes. C'est la possibilité où l'on a le plus de liberté.
  - Les autres personnages, eux, agissent selon ce que l'intro dit d'eux. Event 11 : l'inconnue qui rabat les voyageurs vers un guet-apens passait des heures à raconter des histoires au joueur muet, puis se vexait de son silence. Une rabatteuse ne perd pas son temps avec un voyageur qui se méfie : elle se trouble et s'éloigne, ou rejoint ses complices, que le joueur peut suivre.
- **Un personnage garde la même attitude envers un même profil dans tout l'event.** Si l'équipage traite un joueur au karma bas comme l'un des siens quand il accepte, il ne le canarde pas quand il refuse.

### Combien et lesquelles

- **Par possibilité :** au moins 3 issues, dont au moins une sans condition. Le cas général tient en quelques issues (6 sans condition au plus). Les issues rares, réservées à un familier, un badge, une classe ou un profil particulier, n'ont pas de plafond : ajoutes-en autant que la scène s'y prête (event 10 : la loutre qui plonge, l'ours qui pêche comme au saumon, le chat qui vole la prise).
  - Des paliers complémentaires seuls (vitesse faible / moyenne / forte) ne suffisent pas : un joueur donné retomberait toujours sur la même issue. Ajoute une ou deux issues sans condition pour la variété (event 12, emprunter le pont et traverser à la nage).
  - **Pense au joueur le plus courant.** Le karma n'est pas encore en production : pour l'instant, tous les joueurs sont à 0, et les issues de karma ne leur apportent aucune variété. Un joueur au karma 0, sans familier, doit avoir au moins deux issues possibles à chaque choix, quels que soient son niveau et ses statistiques. Event 13 : neuf issues de karma, mais un joueur courant qui proposait son aide aux gardes obtenait toujours le même refus poli. Le validateur avertit d'un tel choix (sauf `end`).
  - **Pas deux fois la même scène.** Deux issues d'un même choix qui ne diffèrent que par la durée ou le montant n'en font qu'une. Event 11 : dans `end`, l'inconnue parlait au joueur dans deux issues, une heure dans l'une, des heures dans l'autre. Garde-en une, ou change ce qui se passe.
- **Pour tout l'event :**
  - environ 2 à 4 fois plus d'issues que l'original ;
  - environ les trois quarts sont conditionnelles ;
  - une ou deux possibilités nouvelles au plus.
- **Le cas général d'abord.** Chaque possibilité traite le cas général sans condition, ou avec une paire de conditions complémentaires (défense `max` 519 / `min` 520). Une issue conditionnelle fait basculer la situation pour un profil particulier ; elle ne doit jamais pénaliser une force *par accident*, c'est-à-dire en réservant aux forts un risque que la situation fait courir à tout le monde.
  - Faux (event 2, ignorer le chien) : seule une défense ≥ 400 donnait une issue où le chien attaque. Les autres joueurs n'étaient jamais attaqués : avoir une grosse défense ajoutait un risque.
  - Juste : le chien attaque tout le monde (défense `max` 519, -20 PV) ; une bonne armure réduit les dégâts (défense `min` 520, -8 PV).
  - Juste aussi, sans complémentaire (event 10, aider le pêcheur) : une attaque faible ajoute un risque de chute, mais le cas général, tirer la ligne avec lui, est déjà traité sans condition.
- **Une vraie conséquence pour les meilleurs.** Une issue réservée à un joueur fort ne se contente pas d'être « la même, sans dégâts » : il prend l'initiative et ça change la suite. Event 11 : il repère le guet-apens, capture un brigand, le livre à la garde contre une prime et repart vers Claire de Ville (`mapTypesDestination`). Les destinations et `forceStayInCity` font de bonnes conséquences.
- **Le revers d'une force.** Toutes les stats ne doivent pas jouer dans le même sens : quand c'est la force elle-même qui cause le problème, une issue où un joueur fort s'en sort moins bien est bienvenue. Elle s'ajoute aux issues habituelles de ce joueur, sans les remplacer.
  - Le pont pourri cède sous le poids d'une lourde armure (event 12, défense `min` 740) ; une armure gorgée d'eau tire le nageur vers le fond.
  - Une attaque trop forte casse la canne du pêcheur (event 10, attaque `min` 780) ou défigure le marchand qu'on voulait juste bousculer.
  - Un coureur trop rapide rate la marche effondrée (event 2, vitesse `min` 500).
  - Le malus reste petit (étourdi, quelques PV, quelques pièces) : c'est un clin d'œil, pas une punition.
- **Chaque profil doit avoir au moins une issue possible**, karma et familier compris.
  - Le test `eventsRequirements.test.ts` ignore le karma et les familiers.
  - Or une liste d'issues valides vide fait planter `pickRandomOutcome` : `random-js` lève une erreur sur `pick([])`. Le choix reste affiché : seul un `condition` posé sur la possibilité elle-même la masque.
  - Le test `eventsRequirements.test.ts` explore toutes les conditions (karma, familier, cuisine, matériaux, enchantement compris) et donne le profil sans issue.
  - Piège fréquent : deux plages qui ne se touchent pas (`speed` `max` 200 et `min` 250 laissent 201 à 249 sans issue). Les plages opposées doivent se recouvrir ou se toucher, sinon il faut une issue sans condition.

### L'équilibre entre les profils

Aucun profil de joueur ne doit prendre cher trop souvent, et aucune carte ne doit être sans risque ou trop punitive. `scripts/balance.mjs` le mesure sur vingt profils types tirés des joueurs réguliers de la production : une issue « coûte » quand elle enlève au moins 10 % de la vie, bloque 3 h 20 ou prend 250 pièces, et elle « rapporte » quand elle donne au moins 125 pièces, un objet ou 5 % de la vie. Méthode, profils et bornes : `references/balance.md`.

- **Ce qui compte, c'est le global.** Les bornes portent sur tout le jeu : chaque profil prend cher entre 8 % et 25 % du temps, et aucune carte n'est sans risque (moins de 5 %). Un event seul peut sortir des repères, surtout tant que tous ne sont pas réécrits.
- **Un risque élevé est permis s'il est compensé.** Une carte, un event ou un choix à haut risque et haute récompense est bienvenu, tant que ce qu'on y gagne compense ce qu'on y perd. La valeur moyenne d'une carte reste à moins de 5 points de celle du profil sur tout le jeu : en dessous, c'est une zone noire ; au-dessus, une zone dorée. Un choix prudent reste prudent dans tous les cas.
- **Les gains se vérifient comme les pertes.** Chaque profil gagne entre 12 % et 40 % du temps, à 10 points d'écart au plus des autres profils. Aucune carte n'est stérile (moins de 5 % de gains), et chaque profil peut gagner quelque chose dans au moins un choix de l'event.
- **Un léger avantage aux meilleurs profils est voulu**, pas un gros : 10 points d'écart au plus entre le profil le plus exposé et le moins exposé, et jamais un profil plus fort qui prend cher plus souvent qu'un plus faible.
- **Les events relus sont immuables.** Leurs chiffres guident les autres : avant d'écrire un event, regarde si sa carte est une zone blanche (ajoute un risque) ou noire (ajoute une porte de sortie), et quels profils les events voisins exposent déjà.
- `validate.mjs` affiche comment la réécriture déplace les chiffres globaux et les bornes ; c'est une information, pas une erreur.

### Texte et mécanique

- **Chaque issue a son texte et chaque texte son issue.** La mécanique doit correspondre au texte :
  - une perte de vie est une blessure ;
  - `money` est un gain de pièces ;
  - `randomItem` est un objet ;
  - `lostTime` est du temps perdu ;
  - `effect` doit être plausible : `sleeping` quand le joueur dort, `drunk` quand il a bu, `scared` (effrayé) quand il tremble de peur plutôt qu'une simple perte de temps (event 20, le joueur figé à l'entrée de la ruelle).
  - Un lit est partagé avec celui de la maison et de l'auberge : une issue où le joueur dort dans un lit (chambre, dortoir, lit d'un hôte, couchette) pose `"useBed": true`. Elle disparaît si le joueur a dormi dans un lit dans les dernières 24 heures, et l'empêche de redormir dans un lit ensuite (event 13, le dortoir de la Halte des Braves). Voir `reference.md`, section « Dormir dans un lit ».
  - `confounded` veut dire **étourdi** (pas « confus ») : c'est l'altération d'une petite blessure, d'un coup ou d'une chute légère (event 10, tomber dans le lac avec le pêcheur ; event 11, une entaille au bras). Garde `hurt` pour une vraie blessure, et ne mets aucune altération pour une égratignure.
  - **L'altération suit la partie du corps touchée.** Un pied écrasé ou brûlé, une cheville tordue : `feetHurt` (le joueur boite). Un coup à la tête : `confounded`. La douleur n'étourdit pas : *Étourdi par la douleur* ne se dit pas (event 14, un soc brûlant sur le pied, passé à `feetHurt`).
  - **Un remède servi au joueur le soigne.** Une tisane, une soupe chaude ou un bouillon qu'on lui sert rend un peu de vie (`health` +5 à +15), et le texte dit qu'il en profite (*qui vous requinque*). Il n'a pas à parler d'altération : le joueur peut arriver malade ou blessé, mais la plupart ne le sont pas. Event 28 : la tisane brûlante des Annonciateurs ne rendait rien ; même correction pour la soupe du relais de la Garde (43) et la tisane de Gruffo (58).
  - **Une affection n'arrête pas le trajet.** Depuis la refonte des altérations, `hurt`, `injured`, `sick`, `lost`, `drunk`, `freezing`, `starving`, `confounded`, `scared`, `burning`, `soaked` et `wellFed` suivent le joueur pendant qu'il voyage ; seules les activités (`occupied`, `sleeping`, `feetHurt`, `working`, `jailed`, `fished`) le bloquent. Un texte qui donne une affection ne dit donc pas *vous restez des heures étendu sur les pavés* ni *avant de pouvoir repartir* : il montre le joueur qui repart avec sa blessure (*vous vous éloignez en vous tenant aux murs*). Des heures perdues s'écrivent avec `occupied` et `lostTime`.
  - **Avec `lost`, le joueur est encore perdu à la fin du texte** : le jeu tire aussitôt sa prochaine destination au hasard. Le texte ne dit donc pas qu'il retrouve son chemin. S'il le dit, c'est la fin du texte qu'on change, pas l'altération (le propriétaire). Event 1 : *Vous tournez en rond pendant des heures avant de retrouver le chemin* est devenu *Vous tournez en rond, et quand vous voulez revenir au sentier, vous ne savez plus de quel côté le chercher*. Une issue `lost` n'impose pas de destination (`mapTypesDestination`), sinon le tirage ne joue qu'au départ suivant. Le validateur et le test `EventDestinations.test.ts` le refusent.
  - **Le geste après une blessure est celui qu'on ferait.** On bande un pouce écrasé, on plonge une brûlure dans l'eau froide, on presse une plaie. On ne *secoue pas la main* après un coup de marteau (event 14).
  - **Un vol suppose que le joueur ne peut pas l'empêcher.** On se sert dans sa bourse quand il est à terre, sonné, épuisé, tenu en joue, battu au combat, ou à son insu (un pickpocket). Pas au milieu d'une bagarre : le pilleur qui vient d'entailler le bras d'un joueur encore debout n'a pas le temps de fouiller sa bourse, et la perte d'argent a été retirée (event 25).
- **La gravité du texte suit la perte de vie.** Un chien qui mord *encore et encore* ne colle pas à -25 PV ; une mâchoire de piège qui s'enfonce dans la cheville vaut -40 PV. Ajuste le texte ou le chiffre.
- **Le texte décrit la stat, pas l'équipement.** Une défense faible, c'est *sans bonne armure* : le joueur en porte une. *Sans armure* fait croire à un inventaire vide. De même, une attaque faible n'est pas *sans arme*.
- **Pas d'équipement que le joueur ne porte pas vraiment.** Un joueur peut se battre à mains nues (l'arme 0, *Poing*) et sans armure. Le texte ne parle de *votre arme*, *votre lame*, *votre pioche* ou *votre armure* que si une condition le garantit : `"equipment": ["weapon"]`, `weaponTags`, `weaponLevel` `min` 1 ou un enchantement d'arme pour l'arme ; `"equipment": ["heavyArmor"]` pour l'armure. **Une statistique forte ne garantit rien** : une potion donne jusqu'à 327 de défense, et un mage atteignait ainsi la *lourde armure* de l'event 5 (le propriétaire). La case armure contient un bouclier une fois sur deux, donc `armorLevel` et un enchantement d'armure parlent de *votre équipement*, pas de *votre armure*. Une arme n'est pas toujours en métal : *votre arme rougeoie*, pas *le métal*. Sinon, le joueur se sert de ce qu'il trouve sur place (*une grosse pierre*, *la pointe d'un bâton*) ou le texte reste neutre (*vous encaissez le choc*). Event 3 : *Attaquer le cadenas à coups de pioche* est devenu *Forcer le cadenas*, avec une pierre dans le cas général et une meilleure issue pour une arme lourde (`weaponTags` `blunt`).
- **Le temps suit la durée.** Le joueur n'a pas d'horaire : jamais *en retard*, *avec du retard*, *plus tard que prévu* (écris *plus longtemps que prévu*). Le mot dépend des minutes perdues (`lostTime`, ou la durée de l'altération) : *un moment* sous 30 minutes, *plus longtemps que prévu* vers une heure, *des heures* à partir de 90 minutes.
  - *Plus longtemps que prévu* suppose que le joueur s'attendait à mieux : il ne va pas avec un joueur expérimenté qui sait ce qui l'attend. Event 8 : le vétéran qui attend que le brouillard se lève l'attend *patiemment*, car il sait qu'un brouillard de montagne ne se dissipe pas en quelques instants (le propriétaire).
- **Pas de temps perdu gratuit.** Une perte de temps (`lostTime`) se voit dans le texte : une attente, une hésitation, une tâche, un détour, une dispute, une chute dont on se remet. Traverser prudemment, passer son chemin, acheter, s'enfuir ou passer sans ralentir ne coûtent rien. Event 21 : traverser le pont pas à pas, atteindre l'autre bord sans encombre, coûtait 10 minutes que rien ne justifiait ; un malus sans raison est injuste pour le joueur (le propriétaire).
  - La durée se montre par le geste plutôt que par un *long moment* plaqué pour justifier la perte de temps, et un gain d'affection (`petLove`) par un geste envers le familier. Event 25 : *Vous vous accroupissez pour le calmer un long moment* est devenu *Vous vous accroupissez et le caressez lentement. Rassuré, il vous lâche petit à petit* : la caresse et le *petit à petit* donnent à la fois le temps et l'affection.
  - Pas de durée chiffrée, même pour dire quand une chose arrive : *une heure plus tard* annonce une altération 🕐 que l'issue n'a pas. Le texte enchaîne simplement. Event 24 : *et une heure plus tard, des nausées vous plient en deux* est devenu *et des nausées commencent à vous plier en deux*. Le validateur avertit des durées chiffrées.
  - Un *long moment* peut décrire quelques minutes quand la scène les rend longues : appeler en vain un familier qui refuse de suivre, attendre sous le regard d'un garde. Le mot dit ce que ressent le personnage, pas seulement ce qu'indique l'horloge (le propriétaire).
  - Et l'action racontée prend vraiment ce temps. Des heures se passent à lire des années de comptes, à faire du porte-à-porte ou à bâtir un radeau, pas à décoller quelques pages ni à panser une coupure. Event 18 : *après des heures d'essais* pour séparer des pages collées est devenu une lecture des registres depuis le début, qui bute sur les derniers mois effacés ; une main entaillée qui *saigne des heures* est devenue une plaie recousue au port, qu'il faut laisser reposer.
- **La récompense suit l'exploit raconté.** Un combat glorieux rapporte plus qu'une bourse ramassée ; une humiliation coûte plus de karma qu'une maladresse (event 10, -12 au lieu de -10).
- **Ose les extrêmes, dans les deux sens.** Une issue n'est pas un compromis prudent : l'ampleur suit la scène. Une charge de cheval, une bande qui vous roue de coups ou une chute dans un puits font très mal ; la récompense d'un exploit rare ou d'un badge que presque personne n'a reste dans les mémoires. Mesure du 14/12/2026 : la réécriture avait aplati les deux bouts. Les pertes de vie médianes étaient passées de -20 à -8, le dixième le plus lourd de -60 à -25, et les pertes de 40 ou plus de 21 % à 3 % des pertes ; les gains d'argent médians de 250 à 150, le dixième le plus gros de 785 à 300 (le propriétaire : « tu évites les extrêmes en perte de PV, et tu n'es jamais extrêmement généreux »).
  - Les repères, pour une vie maximale de 72 (débutant) à 250 (vétéran) :

    | Ce que raconte le texte | `health` | Altération |
    |---|---|---|
    | une égratignure, un bleu | -2 à -8 | aucune |
    | un coup, une chute légère | -10 à -20 | `confounded` |
    | une vraie blessure : morsure, chute lourde, coups | -25 à -45 | `hurt`, ou celle du membre touché |
    | une blessure grave : charge, piétinement, chute dans un puits ou un ravin, une bande qui vous roue de coups | -50 à -80 | `injured` |
    | une catastrophe, rare et portée par une condition (épuisé, très faible) | -100 et plus | `injured` |
    | un en-cas / un repas / un festin ou de vrais soins | +5 à +15 / +20 à +40 / +50 à +100 | |
    | quelques pièces / une bourse / une belle bourse | 20 à 80 / 100 à 250 / 300 à 600 | |
    | un trésor, la récompense d'un profil exceptionnel | 1 000 à 3 000 pièces, un objet rare (`randomItem` `rarity` `min` 5), des gemmes (`gems`), de l'expérience (`bonusExperience` 500 à 2 000) | |

  - Le jeu fait varier `health` et `money` de ±20 % autour du chiffre écrit, combats compris, sauf l'argent que le joueur paie (tag `moneyUsage`). Le chiffre écrit reste la moyenne.
  - Les conditions les plus rares paient le plus. Un badge qu'ont 0 à 3 % des joueurs, un niveau 140 ou une attaque de 780 qui n'est pas le revers d'une force donnent une issue mémorable, pas un objet ordinaire ni un simple détour. Event 21 : Talvar, qui reconnaît le joueur au badge `animal_lover`, ne lui faisait faire qu'un détour de 15 minutes ; il lui offre maintenant l'un des trésors de sa collection (`rarity` `min` 5).
  - Les extrêmes restent rares et portés par la scène : le palier le plus faible d'une épreuve dangereuse, le joueur épuisé, la condition la plus rare. L'équilibre se juge sur l'ensemble du jeu (`references/balance.md`), et un risque élevé est permis quand ce qu'on gagne ailleurs le compense. Le validateur signale un event dont aucune issue ne fait vraiment mal ni ne paie vraiment.
- **Une trouvaille a une raison d'être là.** Un objet caché sous une planche du pont, sans explication, ne tient pas ; un objet abandonné dans les roseaux de la rive, repéré par un œil exercé, si.
- **Un familier flaire ce qui sent.** Ce qu'il trouve au flair a une odeur : de la nourriture, du gibier, des champignons, de l'eau, du sang, l'odeur de quelqu'un. Une bourse ou un coffret ne sent rien. Event 5 : *votre familier flaire quelque chose* et mène le joueur *jusqu'à une bourse de cuir tombée dans les ronces* est devenu une touffe de champignons flairée au pied de la haie. Un objet reste possible quand le texte dit quelle odeur le familier suit : event 9, il renifle les mains du paysan, puis retrouve sa fourche dans le foin ; event 7, il gratte le plancher, une souris en jaillit, et la vieille bourse était au fond de son nid. Le validateur avertit d'un familier qui flaire puis déterre une bourse, un coffret ou un sac.
- **Une ruse tient debout des deux côtés.** Qui l'a préparée, pourquoi, et quand le joueur la découvre, au moment où il la découvrirait vraiment. Event 71 : une bourse remplie de noyaux de dattes, que le joueur ne découvre qu'en la vidant loin de la tente, ne tient pas. Personne ne range des noyaux dans une bourse, et on sent tout de suite la différence. Ce qui tient : Xirtex attendait ce voleur au karma bas et lui a préparé un leurre, une bourse lourde remplie de cailloux plats qui tintent comme des pièces, que le joueur ouvre au clair de lune à peine sorti.
  - Un vol à l'insu du joueur montre comment le voleur s'y prend. Event 4 : la bourse se vidait pendant que le joueur faisait un vœu les yeux fermés, en pleine nuit, sans qu'il sente rien. C'est devenu un passant qui le heurte en marmonnant une excuse, le geste classique du pickpocket, que le joueur ne comprend qu'en reprenant sa marche (le propriétaire).
- **Une perte de temps plutôt qu'une altération lourde** quand la situation est bénigne : se perdre dans une auberge en ruine, c'est fort ; mettre longtemps à en ressortir (`occupied`), c'est juste.
- **Le mot du texte suit le seuil**, et inversement.
- **La condition est la cause de ce qui arrive.** Le joueur doit pouvoir relier son issue à ce qui la déclenche. La fatigue dépend de l'énergie (`energyPercent`), pas de la vitesse. La vitesse sert à rattraper, esquiver, se rattraper à temps ou fuir, et le texte le montre (*Trop lent pour l'éviter…*, *vous ne vous rattrapez pas à temps*). Event 14 : continuer malgré la fatigue faisait s'effondrer les joueurs à 10 de vitesse ou moins et donnait des ampoules aux autres ; c'est maintenant l'énergie qui décide (`max` 15 : il s'endort au bord du chemin ; 16 à 50 : il traîne les pieds).
  - La défense mesure ce que le joueur encaisse, pas sa méfiance. Ne force pas un lien avec la stat en citant l'équipement à côté de l'action. Event 69 : *vous gardez votre armure et refusez le vin : on ne sait jamais, avec une inconnue* posait une condition de défense sur un refus qui n'a rien à voir avec l'armure, et le joueur méfiant mangeait quand même le pain de l'inconnue. Maintenant, Donia bénit l'armure à grands coups de bâton, et c'est elle qui repart en se frottant le poignet. De même, une vitesse qui servait à repérer un coin sec avant tout le monde est devenue un joueur qui se fait bénir en marchant, trop vite pour que Donia suive (le propriétaire).

### L'échelle des seuils

L'échelle est calée sur les 130 joueurs réguliers en production, c'est-à-dire ceux qui ont joué au moins 3 jours sur 14. Les statistiques comptent l'équipement et la potion. Le niveau médian est 96.

| Le texte décrit… | `level` | `attack` | `defense` | `speed` | Part des joueurs |
|---|---|---|---|---|---|
| un débutant | `max` 30 | `max` 90 | `max` 60 | `max` 25 | 10 % (20 % en vitesse) |
| un joueur encore faible | `max` 55 | `max` 230 | `max` 180 | `max` 40 | 25 % |
| un joueur correct, pas nul | `min` 120 | `min` 600 | `min` 520 | `min` 350 | 25 % |
| un joueur fort, un vétéran | `min` 130 | `min` 700 | `min` 740 | `min` 500 | 10 % |
| un joueur exceptionnel | `min` 140 | `min` 780 | `min` 860 | `min` 560 | 5 % |

- **« Fort » veut dire vraiment fort**, le premier dixième. Être dans le premier quart, c'est juste « correct ».
- **Des paliers plutôt qu'un seuil binaire.** Entre une défense de 519 et de 520, le joueur ne doit pas passer de « se faire déchiqueter » à « s'en sortir indemne ». Quand une stat fait varier un malus ou un bonus, on le gradue en trois paliers :

  | | Faible | Moyen | Fort |
  |---|---|---|---|
  | `attack` | `max` 230 | `min` 231, `max` 599 | `min` 600 |
  | `defense` | `max` 180 | `min` 181, `max` 519 | `min` 520 |
  | `speed` | `max` 40 | `min` 41, `max` 349 | `min` 350 |
  | `level` | `max` 55 | `min` 56, `max` 119 | `min` 120 |
  | Malus | lourd | léger | rien |
  | Bonus | rien | un petit quelque chose | tout |

  - Exemple, event 10 (aider le pêcheur) : attaque faible, vous tombez à l'eau et vous blessez ; moyenne, vous dérapez sur les planches et vous écorchez les genoux ; forte, vous remontez une prise rare.
  - Exemple, event 2 (ignorer le chien) : défense faible -25 PV, moyenne -12, forte -3.
  - Un malus réservé aux plus faibles, sans palier moyen, reste possible si le cas général est traité par ailleurs (event 10 : seul un joueur faible peut tomber à l'eau).
  - **Deux paliers voisins peuvent se chevaucher.** Ils n'ont pas à se toucher bord à bord (`max` 25 puis `min` 26) : un joueur pris dans le chevauchement tombe sur l'une ou l'autre issue, ce qui adoucit le passage d'un palier à l'autre et varie l'event pour lui. Event 6, la branche morte : vitesse `max` 25 (vous la recevez sur le pied), `min` 11 et `max` 134 (un bond de côté, un peu tard), `min` 135 (vous l'évitez). Les deux textes doivent rester vrais pour tout joueur du chevauchement : un palier moyen raconte une issue moyenne, pas un exploit (le propriétaire).
- **La difficulté change d'un event à l'autre.** Si tous les events coupent aux mêmes valeurs, le joueur passe d'un coup de « ne réussit rien » à « réussit tout » quand il franchit l'attaque 600 ou la défense 520. Chaque épreuve a sa difficulté, tirée de la scène : écarter un chien n'est pas traverser un torrent. Choisis pour chaque épreuve un des quatre paliers ci-dessous (bornes incluses), et varie-les d'un event à l'autre ; le palier standard ne doit pas être celui de tous les events.

  | Difficulté | Exemple de scène | Échec (lourd) | Moyen | Réussite | `attack` | `defense` | `speed` | `level` |
  |---|---|---|---|---|---|---|---|---|
  | facile | écarter un chien, attraper une noix | 10 % les plus faibles | | la moitié des joueurs | 90 / 91-439 / 440 | 60 / 61-339 / 340 | 10 / 11-134 / 135 | 30 / 31-95 / 96 |
  | standard | aider à tirer une ligne | le premier quart | | le dernier quart | 230 / 231-599 / 600 | 180 / 181-519 / 520 | 40 / 41-349 / 350 | 55 / 56-119 / 120 |
  | difficile | traverser un torrent, maîtriser un garde | la moitié des joueurs | | le premier dixième | 440 / 441-699 / 700 | 340 / 341-739 / 740 | 135 / 136-499 / 500 | 96 / 97-129 / 130 |
  | très difficile | soulever une poutre de pont-levis, battre un vétéran | les trois quarts | | les 5 % meilleurs | 600 / 601-779 / 780 | 520 / 521-859 / 860 | 350 / 351-559 / 560 | 120 / 121-139 / 140 |

  Le mot du texte suit le palier : l'échec d'une épreuve facile est celui d'un débutant, la réussite d'une épreuve très difficile celle d'un joueur exceptionnel. Le validateur avertit quand toutes les épreuves d'un event sont au palier standard.

  Les paliers sont des repères : une épreuve peut couper entre deux paliers si la scène le demande. Un geste simple ne se réserve pas au premier dixième. Event 20 : intimider le garde coupait à 600 et 780 d'attaque (très difficile), et un joueur à 550, une très bonne attaque, prenait la pire issue ; l'épreuve coupe maintenant à 250 et 500 (le propriétaire).

  La difficulté suit l'adversaire. Un pilleur, un voleur ou deux pilleurs qui fuient dès qu'on marche sur eux ne demandent pas le premier dixième : un joueur correct les maîtrise. Event 25 : le pilleur au couteau coupait à 440 et 700 d'attaque (difficile) ; il coupe à 280 et 520, entre facile et standard, comme les pilleurs du tombeau de l'event 45 (relecture). Le validateur avertit d'une épreuve difficile contre un adversaire ordinaire.
- **De la variété dans les seuils.** Les joueurs réguliers sont nombreux tout en haut, avec un creux autour du niveau 80 : ne mets pas tous les seuils tout en haut. Quelques issues vraiment réservées aux meilleurs, qu'on découvre tard, c'est voulu ; mais chaque event a aussi des issues pour les joueurs faibles et moyens.
- **Un niveau 60 est encore le début du jeu.**
- **Conditions particulières.** Leurs règles et leurs exemples sont dans `references/conditions.md` ; lis la partie qui concerne l'issue que tu écris.
  - *Relatif au niveau* : une statistique se juge à niveau égal ; le quart le plus faible et le plus fort de chaque tranche de niveau.
  - *Vitesse très basse* : 12 % des joueurs réguliers, surtout les classes en armure lourde ; le texte montre une lenteur.
  - *Classes et familiers* : une issue qui ne touche que 1 à 2 % des joueurs est voulue. Une capacité partagée passe par `petTags`, et le tag se voit dans la scène ; `petRarity` appelle un geste que tout familier peut faire ; pas de chien par réflexe ; `petLove` pour un moment partagé ; `excludedPetTypeIds` pour le gibier de l'espèce du familier ; un familier donné (`givePet`) va à un joueur qui n'en a pas (`hasPet` `false`, voir « Donner un familier » dans `reference.md`).
  - *Cuisine, matériaux, équipement* : un novice en cuisine, c'est `cookingLevel` `max` 30 ; un matériau raconte ce que le joueur a dans son sac, `consumeMaterials` quand il sert vraiment, et on varie les matériaux, les cordes étant déjà partout (`reference.md`, « Varie les matériaux ») ; un équipement rare peut se montrer.
  - *Argent du joueur* : un achat n'exige pas la somme, puisque l'argent ne descend jamais sous zéro ; une condition d'argent raconte une bourse presque vide ou riche, pas un prix.
  - *Badges* : seulement ceux de la fiction, montrés comme le karma.
  - *Combats* : un choix par event au plus, un niveau fixe qui change selon l'adversaire, `energyPercent` `min` 40 et une issue « fatigué » `max` 39.
  - *Une issue qui laisse une trace* : `introVariant` change l'intro des visites suivantes jusqu'à ce qu'une issue la retire en jeu (`removeIntroVariant`, au moins une par trace), `requirements.introVariant` et `excludedIntroVariants` réservent ou masquent une issue selon la variante affichée. Un autre event peut lire la trace (`requirements.traces` et `excludedTraces`), sans jamais la poser ni la retirer : seul l'event qui la laisse la retire.
- **Gain de temps.** Une issue où l'on emmène le joueur (une charrette, un cavalier, une barque qui coupe à travers le lac) peut lui faire gagner du temps sur le trajet qu'elle lance (`timeGain`, en minutes, au plus la moitié du trajet). Un small event le raconte au premier report de ce trajet, avec le texte `timeGains.<issue>` : la suite de la scène, puis le joueur qui continue à pied. L'issue raconte le départ, pas tout le trajet. Event 23 : la troupe de comédiens emmène le joueur vers Claire de Ville ; au report suivant, le chariot cahote tant qu'il en descend pour finir la route à pied (le propriétaire). Format et contraintes : `reference.md`, section « Gain de temps ».
- **Karma.**
  - Il part de 0, reste entre -100 et 100, et n'est pas encore en production.
  - Les seuils sont `min` 0, 50, 80 ou 100, et `max` -30 ou -50.
  - Une issue le change de ±1 à ±5 pour un petit geste, de -10 à -20 pour un acte grave, et de +8 à +15 pour un acte vraiment généreux.
  - **Une interaction avec un autre humain touche presque toujours le karma.** Le karma suit ce que le joueur fait aux autres, pas ce qui lui arrive.
  - **Le karma suit ce que voient les témoins, pas seulement l'intention.** Le karma est une réputation : un sauvetage trop brutal, vu de tous, la ternit. Event 20 : le joueur qui brise la mâchoire du garde corrompu devant les passants s'éclipse sous leurs regards méfiants (-3), même s'il voulait aider la femme.
    - Il monte quand le joueur aide, partage, rend service, tient parole ou se montre aimable. Un échange cordial vaut +1.
    - Il baisse quand le joueur vole, ment, triche, menace, bouscule, se moque ou laisse tomber quelqu'un qui lui demandait de l'aide. Un refus sec vaut -1.
    - Il ne bouge pas quand le joueur ne fait rien à personne : il est la victime (on le vole, on l'escroque), il subit un accident, ou il ne fait que croiser quelqu'un.
    - L'intention compte plus que le résultat : un joueur qui aide le pêcheur et tombe à l'eau gagne quand même un peu de karma. Event 13 : les marchands qui l'invitent à leur table promettent de parler de lui sur les routes (+2).
    - Le validateur avertit des issues qui nomment une personne sans changer le karma ; chacune se tranche à la main.

## Workflow avec l'atelier

Les scripts sont dans `scripts/` à côté de ce fichier, et se lancent depuis la racine du dépôt. Ils travaillent dans `.event-rewrites/` (ignoré par git) : `input/<id>.json` pour l'entrée, `out/<id>.json` pour la réécriture.

1. **Préparer l'entrée.** `node .github/skills/write-event-texts/scripts/prepare.mjs <id> [--draft-ref <commit>]` écrit `input/<id>.json` : les textes et la mécanique de `develop`, le canon du lieu (lu dans la bible) et, avec `--draft-ref`, une version à reprendre (champ `draft`) : le brouillon d'un contributeur, ou `HEAD` pour repasser un event déjà réécrit. Pour un event **nouveau**, qui n'existe pas sur `develop`, prends le premier numéro libre et donne la carte où il se déclenche : `prepare.mjs <id> --new-on-map <id de la carte>`. L'entrée n'a pas d'original, et toutes les possibilités sont nouvelles ; `apply.mjs` crée ensuite le fichier de l'event et son bloc d'emojis.
2. **Écrire la sortie**, en commençant par visualiser la scène (première puce des `notes`). Le rédacteur (souvent un agent, à qui l'on donne `references/brief.md` et, selon le cas, `repasse.md` ou `draft-rework.md`) écrit `out/<id>.json` : `text`, `possibilities`, `data` (le contenu complet de `Core/resources/events/<id>.json`), `icons`, `notes`, et `introVariants` quand une issue laisse une trace.
3. **Valider.** `node .github/skills/write-event-texts/scripts/validate.mjs <id>` vérifie le style, les longueurs, la parité entre textes et données, les destinations et la couverture de tous les profils. Sa section `BALANCE` dit comment l'event déplace l'équilibre global (`references/balance.md`) ; `node .github/skills/write-event-texts/scripts/balance.mjs <id>` en donne le détail profil par profil.
4. **Appliquer.** `node .github/skills/write-event-texts/scripts/apply.mjs [ids]` écrit `Lang/fr/events.json`, `Core/resources/events/<id>.json` et les emojis dans `Lib/src/CrowniclesIcons.ts` (il retire ceux des issues supprimées). Il n'écrit que le français : les autres langues sont à traduire ensuite (`node .github/scripts/check-translations.mjs parity Lang` liste les clés manquantes).
5. **Tester :**
   - `cd Core && npx vitest run __tests__/data/events __tests__/core/eventsRequirements.test.ts` ;
   - `cd Lib && npx eslint src/CrowniclesIcons.ts` ;
   - `node .github/scripts/generate-test-commands-skill.mjs` (la CI vérifie que ce skill est à jour).
6. **Relire sur le site.** Une fois la branche poussée, le site de comparaison (`https://crownicles.github.io/Tools/generators/event-rewrites/index.html?base=develop&head=<branche>`) montre l'avant / après de chaque event modifié.

**Une retouche en série se relit issue par issue.** Quand une demande change un même mot ou une même idée dans plusieurs events (la princesse retirée, un lieu renommé, un seuil déplacé), relis chaque issue touchée en entier, avec son libellé et sa condition : la plaisanterie, le geste ou la condition reposaient peut-être sur ce qui a été retiré. Le retrait de la princesse avait laissé deux issues bancales : un vétéran qui demande un chant d'amour fou sans savoir de qui il est épris (event 46), et un rêve de mariage devenu un couronnement, contre la règle du présent permanent (event 69, le propriétaire).

## Brouillon d'un contributeur

Quand un contributeur envoie sa version d'un event :

1. **Commit de son brouillon, dont il est l'auteur** (`git commit --author="Nom <id+login@users.noreply.github.com>"`). On n'y corrige que ce qui empêche de le lire (JSON cassé, clés mal orthographiées) et on ajoute les emojis des nouvelles issues pour que le jeu puisse les afficher.
2. **Reprise selon ce skill, dans un second commit.** On garde ses idées et ses possibilités, on applique les règles. La consigne de l'atelier pour cette reprise est `references/draft-rework.md`.

Le contributeur n'est pas forcément rédacteur : ses brouillons ont souvent des textes trop longs, des seuils de l'ancien barème, de la religion, du discours direct ou des fautes. C'est le travail de la reprise, pas une raison d'écarter ses idées.

Ses idées ne se perdent pas non plus dans les passes suivantes. Une idée s'écarte pour une raison tirée de ce skill (réaction disproportionnée, religion, doublon de scène), dite dans les notes ; une issue rare (familier, classe, badge) n'est jamais un trop-plein. Préparé avec `--draft-ref`, le validateur avertit des familiers, classes et badges du brouillon qu'aucune issue n'utilise plus. Event 24 : la première reprise avait fait passer le brouillon de Gabriel de 42 à 25 issues ; quinze de ses idées sont revenues ensuite (le propriétaire).

## Relecture finale

Avant de rendre un texte, vérifie chaque point :

1. Il n'a pas de discours direct, pas de mot rare, pas d'expression inventée, pas de phrase où l'on bute.
2. Il se lit encore bien à la centième fois, et l'état du monde reste intact.
3. L'introduction nomme le lieu et garde ce dont les choix ont besoin.
4. Il ne contredit ni le canon du lieu ni le menu de la ville, et ne suppose pas la destination suivante, sauf quand l'issue l'impose ; une issue qui envoie vers un voisin tient encore pour le joueur qui en vient, sinon elle a `avoidPreviousMap`.
5. Chaque condition se montre dans le texte, et chaque seuil correspond au mot de l'échelle.
6. Chaque issue a une mécanique qui correspond au texte, et chaque profil de joueur a au moins une issue.
7. Chaque personnage qui s'en prend au joueur a une raison montrée dans le texte, à la mesure de ce que le joueur a fait, et un choix prudent reste prudent.
8. Le joueur ne fait que ce que son choix annonce (quand il ne répond pas, son personnage est libre).
9. Chaque issue reste vraie avec ce que l'intro dit des choses, des lieux et des personnages.
10. Chaque issue se comprend lue seule, juste après l'intro et le libellé du choix.
11. Le narrateur ne dit rien que le joueur ne puisse voir ou apprendre, et chaque geste est possible à ce moment-là et suit la blessure.
11. La physique tient : tailles, poids, forces et durées vraisemblables, et une solution à la mesure du problème.
12. Quand le joueur se déplace, l'issue dit où il se retrouve, et deux issues d'un même choix ne racontent pas la même scène.
13. Les mécaniques suivent le texte jusqu'au bout : un joueur chassé de la ville part vraiment (`forceLeaveCity`), et le joueur le plus courant (karma 0, sans familier) a au moins deux issues à chaque choix.
14. La scène tient dans l'espace : en te représentant l'intro, chaque issue s'y joue sans changer de lieu en douce, et chaque geste est possible depuis l'endroit où se tient le personnage.

Une relecture ne s'arrête pas aux phrases. Relis aussi les mécaniques de chaque issue, ce que voit le joueur le plus courant et le ton de l'ensemble, puis demande-toi si l'event donne envie d'être rejoué.

## Events validés par le propriétaire

`reviewed.json` liste les events que le propriétaire a relus et validés comme vraiment bien retravaillés, avec la date. Le comparateur (Crownicles/Tools) les marque « ✅ relu ».

- Marquer un event sur demande du propriétaire seulement : `node .github/skills/write-event-texts/scripts/review.mjs <ids>`. Retirer la marque : `--remove <ids>`.
- **Un event validé est figé : on ne le réécrit plus.** Pas de nouvelle passe de style, de familiers ou d'issues en plus. Deux exceptions seulement : une demande du propriétaire sur cet event, ou une erreur objective trouvée lors d'une passe globale (physique impossible, incohérence avec l'intro, mécanique fausse). On la corrige alors au plus près, sans rien réécrire autour et on le dit au propriétaire. `apply.mjs` refuse d'écrire un event validé sans `--allow-reviewed`, pour qu'aucune retouche ne passe par mégarde.
- La marque reste après une retouche. Elle ne se retire (`--remove`) qu'après une énorme modification de l'event.

## Retours du propriétaire

Chaque fois que le propriétaire fait corriger un event, on en tire la règle générale, on l'ajoute à la bonne section de ce skill avec un exemple avant/après, et on la note en une ligne dans `references/journal.md`. Ce journal garde l'historique des relectures et le tableau des premiers exemples relevés.

Quand le propriétaire recopie une issue en y changeant quelques mots, sans autre commentaire, c'est la correction qu'il veut : applique-la telle quelle. Si tu vois mieux, propose ta version à part, sans l'appliquer d'office.
