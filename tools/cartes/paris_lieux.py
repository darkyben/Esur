"""Paris vers 1789 : quartiers (zones) et lieux (régions). Chaque lieu est posé sur un repère encore visible aujourd'hui, après « @ »."""
Z = """
La Cité: Place Dauphine @ Place Dauphine|Le Palais @ Sainte-Chapelle|L’Hôtel-Dieu @ 2.3478,48.8540|Notre-Dame @ Cathédrale Notre-Dame de Paris|L’Île Saint-Louis @ Rue Saint-Louis en l'Île
Saint-Jacques-de-la-Boucherie: Le Grand Châtelet @ Place du Châtelet|Saint-Jacques-de-la-Boucherie @ Tour Saint-Jacques|Rue des Lombards @ Rue des Lombards
Sainte-Opportune: Sainte-Opportune @ 2.3466,48.8597|Quai de la Mégisserie @ 2.3450,48.8586|Rue des Bourdonnais @ 2.3440,48.8603
Le Louvre: Le Louvre @ 2.3385,48.8604|Saint-Germain-l’Auxerrois @ 2.3400,48.8592|L’Oratoire @ Rue de l'Oratoire|Rue de l’Arbre-Sec @ 2.3420,48.8603
Le Palais-Royal: Le Palais-Royal @ Jardin du Palais Royal|Les Tuileries @ 2.3315,48.8622|Saint-Roch @ Église Saint-Roch|Place Louis-le-Grand @ Place Vendôme|La Butte des Moulins @ Rue des Moulins|Le Jardin des Tuileries @ 2.3265,48.8642
Quartier Montmartre: Place des Victoires @ Place des Victoires|La Bibliothèque du Roi @ Rue Colbert|Les Filles-Saint-Thomas @ Place de la Bourse|La Comédie-Italienne @ 2.3375,48.8712|La Porte Montmartre @ 2.3432,48.8702
Saint-Eustache: Saint-Eustache @ 2.3447,48.8638|La Halle au blé @ 2.3424,48.8627|L’Hôtel des Postes @ 2.3430,48.8648
Les Halles: Les Innocents @ Fontaine des Innocents|Le Pilori des Halles @ 2.3460,48.8624|Rue Montorgueil @ 2.3465,48.8655|Rue de la Truanderie @ 2.3488,48.8636
Quartier Saint-Denis: Saint-Sauveur @ 2.3492,48.8664|La Cour des Miracles @ Rue du Nil|La Porte Saint-Denis @ 2.3518,48.8693|Bonne-Nouvelle @ Rue de la Lune
Quartier Saint-Martin: Saint-Martin-des-Champs @ Rue Réaumur~2.3554,48.8662|La Porte Saint-Martin @ 2.3556,48.8688|Rue aux Ours @ 2.3522,48.8632|Rue Quincampoix @ 2.3509,48.8612|Rue du Vert-Bois @ 2.3568,48.8671|Saint-Merri @ 2.3512,48.8588
La Grève: La place de Grève @ 2.3518,48.8565|Saint-Gervais @ 2.3545,48.8557|Le Port au Blé @ Rue des Barres|Rue de la Verrerie @ Rue de la Verrerie
Saint-Paul: Saint-Paul @ 2.3623,48.8536|L’Ave-Maria @ 2.3598,48.8532|Les Célestins @ 2.3648,48.8526|L’Arsenal @ Bibliothèque de l'Arsenal
Sainte-Avoye: L’Hôtel de Soubise @ Hôtel de Soubise|Les Blancs-Manteaux @ Église Notre-Dame-des-Blancs-Manteaux|Rue Sainte-Avoye @ 2.3560,48.8618|Rue des Rosiers @ Rue des Rosiers~2.3592,48.8571
Le Temple: L’Enclos du Temple @ 2.3612,48.8644|Les Enfants-Rouges @ Marché couvert des Enfants Rouges|Les Filles-du-Calvaire @ 2.3655,48.8630|L’Hôtel Salé @ 2.3622,48.8598
Quartier Saint-Antoine: La place Royale @ 2.3656,48.8556|Les Jésuites @ 2.3615,48.8549|L’Hôtel Carnavalet @ Hôtel Carnavalet|La Bastille @ 2.3688,48.8538
La Place Maubert: La place Maubert @ Place Maubert|Saint-Nicolas-du-Chardonnet @ Église Saint-Nicolas du Chardonnet|L’Abbaye Saint-Victor @ Place Jussieu|Le Jardin du Roi @ 2.3595,48.8440|Le port Saint-Bernard @ 2.3585,48.8485
Saint-Benoît: La Sorbonne @ Place de la Sorbonne|Sainte-Geneviève @ Panthéon|Le Collège de Louis-le-Grand @ Rue de Lanneau|L’Estrapade @ Rue Lhomond|Le Val-de-Grâce @ Église du Val-de-Grâce|Saint-Jacques-du-Haut-Pas @ 2.3412,48.8434
Saint-André-des-Arts: Saint-Séverin @ Église Saint-Séverin|Saint-André-des-Arts @ Place Saint-André des Arts|Les Cordeliers @ Rue de l'École de Médecine|Les Grands-Augustins @ Rue des Grands Augustins
Le Luxembourg: Le Luxembourg @ 2.3372,48.8478|Saint-Sulpice @ Église Saint-Sulpice|Le Théâtre-Français @ Place de l'Odéon|La Foire Saint-Germain @ Marché Saint-Germain|Les Carmes @ Rue d'Assas~2.3300,48.8480|Les Chartreux @ 2.3362,48.8436
Saint-Germain-des-Prés: L’Abbaye Saint-Germain @ 2.3335,48.8540|Les Quatre-Nations @ Institut de France|La Charité @ Rue Saint-Benoît|Les Petits-Augustins @ Rue Bonaparte~2.3340,48.8572|Les Théatins @ Rue de Beaune|Rue du Four @ Rue du Four
Le Faubourg Saint-Germain: Les Jacobins @ 2.3272,48.8562|L’Abbaye-aux-Bois @ 2.3262,48.8520|Les Missions-Étrangères @ Rue de Babylone~2.3225,48.8515|La rue de Varenne @ Rue de Varenne|Le Palais-Bourbon @ Palais Bourbon|La Grenouillère @ Rue de Solférino
Les Invalides: Les Invalides @ 2.3125,48.8560|Le Gros-Caillou @ Rue Saint-Dominique~2.3040,48.8597|L’École militaire @ 2.3050,48.8522|Le Champ-de-Mars @ 2.2975,48.8560|La plaine de Grenelle @ Rue du Commerce
Le Faubourg Saint-Honoré: La place Louis XV @ Place de la Concorde|La Madeleine @ Place de la Madeleine|L’Hôtel d’Évreux @ Palais de l'Élysée|Le Cours-la-Reine @ 2.3105,48.8652|Les Champs-Élysées @ 2.3070,48.8690|Saint-Philippe-du-Roule @ Église Saint-Philippe du Roule
La Chaussée-d’Antin: La Chaussée-d’Antin @ Rue de la Chaussée d'Antin|La Ville-l’Évêque @ 2.3205,48.8716|Les Porcherons @ 2.3322,48.8766|Les Capucins d’Antin @ Rue Joubert~2.3290,48.8745|La Petite-Pologne @ Rue de Madrid
Le Faubourg Montmartre: La Grange-Batelière @ Rue de la Grange Batelière|Les Menus-Plaisirs @ Rue Bergère|Notre-Dame-de-Lorette @ 2.3415,48.8762|La Nouvelle-France @ 2.3475,48.8782|La Barrière Blanche @ 2.3330,48.8825
Le Faubourg Saint-Denis: Saint-Lazare @ Square Alban Satragne|Le clos Saint-Lazare @ Place Franz Liszt|La Foire Saint-Laurent @ Gare de l'Est~2.3590,48.8770|Les Récollets @ 2.3612,48.8752
Le Faubourg du Temple: L’Hôpital Saint-Louis @ Hôpital Saint-Louis|La Courtille @ 2.3725,48.8700|Le boulevard du Temple @ 2.3665,48.8668|Rue de Bondy @ 2.3610,48.8705|Montfaucon @ 2.3690,48.8777
Popincourt: Popincourt @ Rue Popincourt|La Roquette @ Square de la Roquette|Le Pont-aux-Choux @ 2.3695,48.8610|La Croix-Faubin @ Rue de la Croix-Faubin|Le Chemin-Vert @ Rue du Chemin Vert~2.3825,48.8615
Le Faubourg Saint-Antoine: Sainte-Marguerite @ Église Sainte-Marguerite|La Folie Titon @ Rue Titon|L’Abbaye Saint-Antoine @ Hôpital Saint-Antoine|Les Quinze-Vingts @ Rue Moreau|La Barrière du Trône @ Place de la Nation
La Rapée: La Rapée @ 2.3695,48.8450|La Grande-Pinte @ Rue de Charenton~2.3925,48.8385|Reuilly @ Rue de Reuilly|Bercy @ 2.3840,48.8360|Picpus @ Rue de Picpus
Le Faubourg Saint-Marcel: Les Gobelins @ Manufacture des Gobelins|La Salpêtrière @ Chapelle Saint-Louis de la Salpêtrière|Saint-Médard @ 2.3502,48.8396|Le Marché aux chevaux @ Boulevard Saint-Marcel|La Butte-aux-Cailles @ Rue de la Butte-aux-Cailles|La Gare @ Rue de Tolbiac~2.3730,48.8290
Le Faubourg Saint-Jacques: L’Observatoire @ 2.3365,48.8365|Port-Royal @ Hôpital Cochin|Les Cordelières @ 2.3460,48.8345|La Tombe-Issoire @ 2.3325,48.8300|La Santé @ 2.3420,48.8315
Vaugirard: Vaugirard @ Rue de Vaugirard~2.2990,48.8405|L’Enfant-Jésus @ 2.3155,48.8460|Le Mont-Parnasse @ Rue Delambre|Les Incurables @ Rue du Cherche-Midi~2.3205,48.8475|La plaine de Montrouge @ 2.3220,48.8340
Montmartre: L’Abbaye de Montmartre @ Église Saint-Pierre de Montmartre|Les Moulins de Montmartre @ Rue Lepic|Clignancourt @ Rue Ramey|Les carrières à plâtre @ Rue Caulaincourt|La Goutte-d’Or @ Rue de la Goutte d'Or
La Villette: La Barrière Saint-Martin @ Rotonde de la Villette|La Chapelle @ 2.3600,48.8890|La Villette @ 2.3760,48.8880|La Barrière Saint-Denis @ Rue de Maubeuge~2.3560,48.8825
Belleville: Belleville @ Rue de Belleville~2.3870,48.8750|Ménilmontant @ Rue de Ménilmontant|Le Mont-Louis @ 2.3935,48.8610|Charonne @ Église Saint-Germain-de-Charonne|La butte Chaumont @ Parc des Buttes-Chaumont
Chaillot: Chaillot @ Église Saint-Pierre de Chaillot|La Visitation @ 2.2890,48.8620|La Pompe à feu @ Place de l'Alma|La Barrière de l’Étoile @ 2.2950,48.8738|Passy @ Rue de Passy|La Muette @ Jardin du Ranelagh
Monceau: La Folie de Chartres @ Parc Monceau|Monceau @ Rue de Lévis|Les Ternes @ Place des Ternes|Batignolles @ Rue des Batignolles|Le Roule @ Rue de Courcelles~2.3050,48.8765
"""
Z = [(a, [p.split(' @ ') for p in l.split('|')]) for a, l in (r.split(': ', 1) for r in Z.strip().split('\n'))]
