import type { Recipe } from '../types/cookbook';

export const CORE_RECIPES: Recipe[] = [
  {
    id: 'VD-001',
    slug: 'black-shito',
    title: 'Black Shito',
    localName: 'Shito',
    pronunciation: 'SHEE-taw',
    language: 'Ga',
    descriptor: 'Ghanaian dark pepper condiment with fried onion, chile, dried seafood, ginger, and garlic.',
    family: 'Ghana Canon',
    part: 'Foundations',
    region: 'coastal-ga',
    regionLabel: 'Coastal Ga & National',
    hostingRole: 'Condiment',
    featuredImage: './images/dish-shito-foundations.jpg',
    
    baseServings: 24,
    yieldText: 'About 3 cups (700 to 800 g)',
    activeMinutes: 35,
    totalMinutes: 140,
    heat: 'Medium-Hot',
    makeAhead: 'Yes; chill 4 days, freeze surplus 3 months',
    allergens: 'Fish, shellfish',
    promise:
      'Deep, savory, spicy, and spoonable, with the sweetness of thoroughly fried onions and the unmistakable flavor of dried seafood. Finished dark brown-black, glossy with oil, and free of raw onion or tomato-paste flavor.',
    identityNote:
      'Shito varies substantially by household in heat, texture, seafood blend, aromatics, and oil level. Va Dunu chooses a medium-coarse, medium-hot family condiment designed for rice, waakye, kenkey, banku, grilled meat, eggs, and sandwiches. It does not claim to be the sole traditional formulation.',
    ingredients: [
      {
        portionKey: 'oil',
        name: 'Neutral oil, plus more only if needed',
        usAmount: 3,
        usUnit: 'cups',
        metricAmount: 710,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I024',
      },
      {
        name: 'Yellow or red onions',
        usAmount: 4,
        usUnit: 'medium',
        metricAmount: 700,
        metricUnit: 'g',
        prep: 'roughly chopped',
        marketSection: 'Produce',
      },
      {
        name: 'Fresh ginger',
        usAmount: 0.5,
        usUnit: 'packed cup',
        metricAmount: 90,
        metricUnit: 'g',
        prep: 'peeled and chopped',
        marketSection: 'Produce',
        pantryId: 'VD-I009',
      },
      {
        name: 'Garlic cloves',
        usAmount: 12,
        usUnit: 'large',
        metricAmount: 55,
        metricUnit: 'g',
        prep: 'peeled',
        marketSection: 'Produce',
      },
      {
        name: 'Scotch bonnet peppers',
        usAmount: 5,
        usUnit: 'peppers',
        metricAmount: 65,
        metricUnit: 'g',
        prep: 'stems removed (use 4 to 6 for desired heat)',
        marketSection: 'Produce',
        pantryId: 'VD-I007',
        substitution: {
          preferred: 'Fresh orange or red Scotch bonnet',
          acceptable: 'Habanero peppers (similar heat, slightly sharper)',
          emergency: 'Thai bird chiles plus 1/2 red bell pepper',
          impact: 'Habanero brings comparable heat with slightly less tropical fruit aroma.',
        },
      },
      {
        name: 'Tomato paste',
        usAmount: 6,
        usUnit: 'oz can',
        metricAmount: 170,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I020',
      },
      {
        name: 'Ground dried shrimp or prawn',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 100,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I002',
        substitution: {
          preferred: 'Whole sun-dried West African shrimp ground fresh',
          acceptable: 'Commercial West African or Asian dried shrimp powder',
          emergency: 'Finely ground dried anchovies plus mushroom powder (for shellfish allergies)',
          impact: 'Mushroom powder yields an entirely different vegetarian shito without coastal umami.',
        },
      },
      {
        name: 'Ground smoked fish or herring',
        usAmount: 0.75,
        usUnit: 'cup',
        metricAmount: 75,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I003',
      },
      {
        name: 'Ground dried chile',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 55,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
      },
      {
        name: 'Black pepper',
        usAmount: 1,
        usUnit: 'tbsp',
        metricAmount: 8,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt, then adjust',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 12,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Dried thyme or rosemary',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 1,
        metricUnit: 'g',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Blend the aromatics without water',
        instruction:
          'Blend onions, ginger, garlic, and Scotch bonnets with {{oil:0.1667}} of the measured oil. Stop when smooth enough to fry evenly; add no water.',
        checkpoint: 'Thick aromatic puree that moves smoothly without pooled water.',
      },
      {
        title: 'Begin the onion fry',
        instruction:
          'Place the remaining oil in a heavy 5- to 6-quart pot over medium heat. Add the blended aromatics carefully. Once bubbling steadily, reduce to medium-low.',
      },
      {
        title: 'Drive off moisture slowly',
        sensoryGuide: 'shito',
        instruction:
          'Cook 45 to 70 minutes, stirring every 5 minutes at first and more frequently as it thickens. Scrape the bottom and corners faithfully.',
        checkpoint:
          'The mixture loses its raw onion smell, deepens from pale to golden brown, and becomes visibly less steamy.',
        timerMinutes: 55,
        timerLabel: 'Shito onion reduction',
      },
      {
        title: 'Fry the tomato paste',
        instruction:
          'Stir in tomato paste and optional dried herb. Cook 12 to 18 minutes, stirring often, until the paste darkens to brick red-brown and no longer smells raw.',
        checkpoint: 'Deep brick-red color and sweet savory aroma with zero metallic sharpness.',
        timerMinutes: 15,
        timerLabel: 'Fry tomato paste',
      },
      {
        title: 'Add the dry seasonings',
        instruction:
          'Reduce heat to low. Stir in dried shrimp, smoked fish, ground chile, black pepper, and salt. The mixture may seize briefly; keep stirring until evenly combined.',
      },
      {
        title: 'Finish the long fry',
        sensoryGuide: 'shito',
        instruction:
          'Cook on low for 35 to 55 minutes, stirring frequently so solids never catch on the pot floor.',
        checkpoint:
          'Very dark mahogany-black, solids taste fried rather than raw, and glossy oil pools clearly around the edges and rises after stirring.',
        timerMinutes: 45,
        timerLabel: 'Shito final slow fry',
      },
      {
        title: 'Taste and calibrate',
        instruction:
          'Taste only after a spoonful has cooled. Add salt, chile, or a small amount of warm oil if the texture is too stiff. Never add water.',
      },
      {
        title: 'Cool rapidly and portion',
        instruction:
          'Cool promptly in shallow heat-safe containers and refrigerate within 2 hours (within 1 hour above 90 F / 32 C). Keep one small working jar refrigerated and freeze the rest in small portions. Use a clean, dry spoon each time.',
      },
    ],
    checkpoints: [
      'Aroma: no raw onion, garlic, or tomato-paste smell.',
      'Color: deep mahogany to near-black, never acrid burnt black.',
      'Texture: spoonable and slightly coarse; oil visibly separates.',
      'Flavor: seafood-rich and chile-forward, with fried-onion sweetness and zero bitterness.',
    ],
    holdingAndStorage:
      'Conservative house food-safety rule: because this home condiment contains low-acid onions, garlic, ginger, and chile cooked in oil without commercial water-activity or pH testing, cool in shallow containers within 2 hours (1 hour above 90 F / 32 C), refrigerate a small working jar at 40 F (4 C) or below for no more than 4 days, and freeze surplus in labeled portions for up to 3 months. An oil layer is not proof of room-temperature safety.',
    failureModes: [
      {
        failure: 'Bitter or scorched',
        cause: 'Heat too high or stirring too infrequent',
        countermeasure:
          'Move immediately to a clean pot without scraping burnt solids; bitterness cannot be cooked out.',
      },
      {
        failure: 'Pale and onion-heavy',
        cause: 'Moisture still remains in the pot',
        countermeasure: 'Continue on low heat and stir frequently until steam subsides.',
      },
      {
        failure: 'Dry and pasty',
        cause: 'Too much solid relative to oil or excessive finishing time',
        countermeasure: 'Stir in warm neutral oil 1 tablespoon at a time until glossy and spoonable.',
      },
      {
        failure: 'Fish powder clumps',
        cause: 'Added over high heat or dumped all at once',
        countermeasure: 'Reduce heat to low and sprinkle gradually while stirring constantly.',
      },
    ],
    pairings: ['VD-009', 'VD-010', 'VD-013', 'VD-014', 'VD-024'],
    research: {
      agreement:
        'Long slow dehydration of aromatics in ample oil followed by dark frying of dried shrimp, smoked fish, and chile creates shito’s defining savor.',
      variations:
        'Coastal Ga households vary between coarse pepper-forward jars, tomato-free versions, or blends featuring dried herring (keta schoolboys) and prekese.',
      vaDunuChoice:
        'A balanced medium-coarse family table jar with conservative 4-day fridge / 3-month freezer food-safety discipline aligned with CDC and NCHFP garlic-in-oil guidance.',
      sources: ['Va Dunu Culinary Standards', 'CDC Botulism Prevention', 'National Center for Home Food Preservation'],
    },
  },
  {
    id: 'VD-002',
    slug: 'house-seasoning-base',
    title: 'Va Dunu House Seasoning Base',
    descriptor: 'Unsalted onion, ginger, garlic, and Scotch bonnet blend for soups, stews, rice, marinades, and grilling.',
    family: 'Va Dunu Standard',
    part: 'Foundations',
    region: 'global-hub',
    regionLabel: 'Va Dunu Core Standard',
    hostingRole: 'Foundation',
    featuredImage: './images/dish-shito-foundations.jpg',
    
    baseServings: 16,
    yieldText: 'About 4 cups (900 to 1,000 g)',
    activeMinutes: 20,
    totalMinutes: 25,
    heat: 'Medium',
    makeAhead: 'Yes; chill 3 days, freeze 2-tbsp portions 3 months',
    allergens: 'None',
    promise:
      'A concentrated, clean aromatic base with ginger in the lead, garlic close behind, enough onion to round the blend, and adjustable chile heat that makes any pot smell unmistakably alive.',
    identityNote:
      'Ghanaian cooks commonly blend combinations of onion, ginger, garlic, and hot pepper for meats, soups, stews, and rice, with no single national formula. Va Dunu keeps this house standard intentionally unsalted and herb-free so each downstream recipe controls its own identity.',
    ingredients: [
      {
        name: 'Yellow onions',
        usAmount: 2,
        usUnit: 'large',
        metricAmount: 500,
        metricUnit: 'g',
        prep: 'peeled and cut into 1-inch pieces',
        marketSection: 'Produce',
      },
      {
        name: 'Fresh ginger',
        usAmount: 2,
        usUnit: 'cups',
        metricAmount: 250,
        metricUnit: 'g',
        prep: 'peeled and sliced thinly across the grain',
        marketSection: 'Produce',
        pantryId: 'VD-I009',
      },
      {
        name: 'Garlic cloves',
        usAmount: 1,
        usUnit: 'packed cup',
        metricAmount: 150,
        metricUnit: 'g',
        prep: 'peeled',
        marketSection: 'Produce',
      },
      {
        name: 'Scotch bonnet peppers',
        usAmount: 3,
        usUnit: 'peppers',
        metricAmount: 38,
        metricUnit: 'g',
        prep: 'stems removed (2 to 4 for desired family heat)',
        marketSection: 'Produce',
        pantryId: 'VD-I007',
      },
      {
        name: 'Cold water',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 120,
        metricUnit: 'ml',
        prep: 'plus up to 2 tbsp only if blades stall',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Prepare for efficient blending',
        instruction:
          'Cut ginger into thin coins across the grain and onions into 1-inch chunks. Split the batch if your blender jar is smaller than 64 ounces.',
      },
      {
        title: 'Break down the firm aromatics first',
        instruction:
          'Add ginger, garlic, Scotch bonnets, and half the water. Blend until finely broken down, stopping to scrape down the jar walls as needed.',
      },
      {
        title: 'Incorporate onions into a thick paste',
        instruction:
          'Add onions in two additions and blend into a thick, mostly smooth paste. Use only enough remaining water to keep the blades moving; never chase a thin pourable juice.',
        checkpoint: 'Mounds softly on a spoon with no large ginger fibers or whole garlic chunks.',
      },
      {
        title: 'Portion and freeze promptly',
        instruction:
          'Set aside only what you will cook within 3 days. Freeze the rest in 2-tablespoon (30 g) silicone molds or portions, then transfer to a labeled freezer bag.',
      },
    ],
    checkpoints: [
      'Aroma: fresh ginger and garlic lead cleanly, rounded by onion.',
      'Texture: thick spoonable paste, never watery juice.',
      'Pan behavior: sizzles immediately in oil without flooding the pot.',
    ],
    downstreamUses: [
      {
        dish: 'Chicken, beef, or goat',
        amount: '3 tbsp (45 g) per lb',
        finish: 'Add salt and dish-specific spices; cook any used marinade thoroughly.',
      },
      {
        dish: 'Fish or seafood',
        amount: '2 tbsp (30 g) per lb',
        finish: 'Pair with salt, lime, and gentler spices; avoid long acidic holds.',
      },
      {
        dish: 'Soup or stew for 6 to 8',
        amount: '1/2 cup (120 g)',
        finish: 'Layer with tomato, stock, whole spices, or herbs as required.',
      },
      {
        dish: 'Rice dish (4 cups dry rice)',
        amount: '1/4 to 1/3 cup (60 to 80 g)',
        finish: 'Combine with tomato base, measured stock, and final salt.',
      },
    ],
    holdingAndStorage:
      'Raw aromatic blend, not a table condiment. Refrigerate working portion up to 3 days; freeze surplus up to 3 months. Never store raw garlic/ginger puree under oil. Once it contacts raw meat or fish, treat as raw marinade and cook thoroughly or discard.',
    failureModes: [
      {
        failure: 'Too watery',
        cause: 'Excess water added during blending',
        countermeasure: 'Freeze as-is and extend frying time slightly in downstream pots; use less water next batch.',
      },
      {
        failure: 'Blender stalls',
        cause: 'Fibrous ginger cut too thick',
        countermeasure: 'Slice ginger into thin coins across the grain and work in two batches.',
      },
      {
        failure: 'Too hot for family table',
        cause: 'Unusually fiery Scotch bonnet harvest',
        countermeasure: 'Blend a pepper-free half batch and stir together until heat balances.',
      },
    ],
    pairings: ['VD-003', 'VD-018', 'VD-024', 'VD-026'],
    research: {
      agreement:
        'Fresh ginger, garlic, onion, and hot chile form the universal aromatic backbone across Ghanaian soups, stews, and grilled proteins.',
      variations:
        'Some households include aniseed (nkitinkiti), rosemary, green bell pepper, or scallions directly in their green/master marinade.',
      vaDunuChoice:
        'Neutral, unsalted four-ingredient base designed for modular freezer portions so weeknight and party prep move twice as fast.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-003',
    slug: 'ghana-tomato-stew-base',
    title: 'Ghana Tomato Stew Base',
    localName: 'Ghana Tomato Stew',
    language: 'Ghanaian English',
    descriptor: 'Long-fried tomato, pepper, onion, and aromatic base for party jollof, stews, eggs, fish, and hosting.',
    family: 'Ghana Canon',
    part: 'Foundations',
    region: 'national',
    regionLabel: 'National Standard',
    hostingRole: 'Foundation',
    featuredImage: './images/dish-shito-foundations.jpg',
    
    baseServings: 16,
    yieldText: 'About 8 cups (1.8 to 2.0 kg)',
    activeMinutes: 30,
    totalMinutes: 140,
    heat: 'Medium',
    makeAhead: 'Yes; chill 4 days or freeze up to 3 months',
    allergens: 'None',
    promise:
      'A deep brick-red, glossy, concentrated stew base with sweet fried onion, fully caramelized tomato paste, softened acidity, and clean chile warmth ready to power any downstream Ghanaian dish.',
    identityNote:
      'Across Ghanaian households, tomato stew is cooked until raw acidity vanishes and oil visibly reappears. Va Dunu isolates that discipline into a neutral batch base. Includes the Va Dunu Roasted Jollof Base protocol (425 F oven char before blending) for smoky depth.',
    ingredients: [
      {
        name: 'Whole peeled tomatoes with their juice',
        usAmount: 2,
        usUnit: '28-oz cans',
        metricAmount: 1590,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Red bell peppers',
        usAmount: 2,
        usUnit: 'large',
        metricAmount: 350,
        metricUnit: 'g',
        prep: 'seeded and chopped',
        marketSection: 'Produce',
      },
      {
        name: 'Yellow onions',
        usAmount: 3,
        usUnit: 'large',
        metricAmount: 750,
        metricUnit: 'g',
        prep: '1 sliced for frying, 2 chopped for blending',
        marketSection: 'Produce',
      },
      {
        name: 'Garlic cloves (for optional Roasted Jollof Base)',
        usAmount: 6,
        usUnit: 'cloves',
        metricAmount: 30,
        metricUnit: 'g',
        prep: 'unpeeled or tucked under onions while roasting so they never scorch',
        optional: true,
        marketSection: 'Produce',
      },
      {
        name: 'Scotch bonnet peppers',
        usAmount: 2,
        usUnit: 'peppers',
        metricAmount: 25,
        metricUnit: 'g',
        prep: 'stems removed (1 to 2)',
        marketSection: 'Produce',
        pantryId: 'VD-I007',
      },
      {
        name: 'Neutral oil',
        usAmount: 1.25,
        usUnit: 'cups',
        metricAmount: 300,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I024',
      },
      {
        name: 'Va Dunu House Seasoning Base (VD-002)',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 120,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-002',
      },
      {
        name: 'Tomato paste',
        usAmount: 12,
        usUnit: 'oz',
        metricAmount: 340,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I020',
      },
      {
        name: 'Bay leaves',
        usAmount: 2,
        usUnit: 'leaves',
        metricAmount: 2,
        metricUnit: 'leaves',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt, starting amount',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 12,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Blend the tomato mixture',
        instruction:
          'Blend canned whole tomatoes with their juice, red bell peppers, 2 chopped onions, and Scotch bonnets in batches until smooth. Add no water. Roasted Jollof option: roast tomatoes, bell peppers, and onions at 425 F (220 C) with a light oil drizzle until browned with scattered char, adding optional whole garlic cloves and Scotch bonnets during the final 10 minutes (or tucked under onions) so they blister without turning bitter, then blend smooth.',
      },
      {
        title: 'Fry the sliced onion',
        instruction:
          'Heat oil in a heavy 7- to 8-quart pot over medium heat. Add sliced onion and bay leaves. Cook 10 to 12 minutes until soft, sweet-smelling, and lightly golden.',
        timerMinutes: 11,
        timerLabel: 'Sweat onions until golden',
      },
      {
        title: 'Fry the seasoning base',
        instruction:
          'Stir in VD-002 House Seasoning Base. Cook 8 to 12 minutes, stirring often, until wateriness subsides and raw garlic odor vanishes.',
        timerMinutes: 10,
        timerLabel: 'Fry aromatic base',
      },
      {
        title: 'Caramelize the tomato paste',
        instruction:
          'Add tomato paste. Cook 12 to 18 minutes, scraping the bottom steadily, until it turns deep brick red, tints the oil, and loses all raw metallic smell.',
        checkpoint: 'Deep brick-red color and toasted sweet-savory aroma.',
        timerMinutes: 15,
        timerLabel: 'Fry tomato paste',
      },
      {
        title: 'Add blended tomatoes in three stages',
        instruction:
          'Pour in one-third of the tomato blend carefully, stir, and return to a steady simmer before adding the next third. Staged addition reduces splatter and keeps the fry active.',
      },
      {
        title: 'Reduce uncovered until oil reappears',
        sensoryGuide: 'tomato',
        instruction:
          'Reduce to medium-low and simmer uncovered 60 to 90 minutes, using a splatter screen instead of a lid. Stir every 10 minutes early and every 3 to 5 minutes near the finish.',
        checkpoint:
          'Reduced by roughly one-third; a spoon drawn across the pot floor holds a clean path for 2 seconds, oil beads clearly at the edge, and a cooled spoonful tastes round with zero raw tomato sharpness.',
        timerMinutes: 75,
        timerLabel: 'Tomato stew reduction',
      },
      {
        title: 'Season lightly and cool',
        instruction:
          'Stir in starting salt, discard bay leaves, and cool rapidly in shallow containers so it reaches the refrigerator within 2 hours (1 hour above 90 F / 32 C). Skim only obvious excess oil and refrigerate it as seasoned cooking oil for eggs or fried rice.',
      },
    ],
    checkpoints: [
      'Color: deep brick red, never pale orange-pink.',
      'Aroma: sweet fried onion and tomato with no raw canned sharpness.',
      'Texture: thick and spoonable with visible oil beads and zero watery halo.',
    ],
    downstreamUses: [
      {
        dish: 'Chicken, beef, goat, or fish stew for 4 to 6',
        amount: '2 to 3 cups',
        finish: 'Simmer with browned protein, meat stock, salt, and dish herbs.',
      },
      {
        dish: 'Party jollof (4 cups dry rice)',
        amount: 'About 2 1/2 cups (or 6 cups per 1 kg rice)',
        finish: 'Build with measured stock, thyme, bay leaf, and Golden Sella rice.',
      },
      {
        dish: 'Ghanaian egg stew for 4 to 6',
        amount: '1 1/2 cups',
        finish: 'Fold in 6 to 8 beaten eggs, sliced onions, and final salt.',
      },
      {
        dish: 'Quick rice and stew meal',
        amount: '1 cup per 2 to 3 diners',
        finish: 'Loosen with splash of stock and serve with crisp salad.',
      },
    ],
    holdingAndStorage:
      'Cool promptly in shallow containers and refrigerate within 2 hours (1 hour above 90 F / 32 C). Refrigerate at 40 F (4 C) or below up to 4 days or freeze up to 3 months. For hosting events, thaw in the refrigerator and bring to a full simmer (165 F / 74 C) before combining with rice or proteins.',
    failureModes: [
      {
        failure: 'Sharp, acidic, or raw flavor',
        cause: 'Undercooked tomato blend or rushed tomato paste fry',
        countermeasure: 'Continue uncovered over moderate heat until deeply reduced before ever considering sugar.',
      },
      {
        failure: 'Paste scorched on pot floor',
        cause: 'Heat too high during tomato paste stage',
        countermeasure: 'Transfer cleanly to a fresh pot without scraping dark burnt sediment.',
      },
      {
        failure: 'Oil never reappears',
        cause: 'Excess water remaining or lid kept on pot',
        countermeasure: 'Keep uncovered with a splatter screen and stir frequently until thickened.',
      },
    ],
    dependencies: ['VD-002'],
    pairings: ['VD-009', 'VD-010', 'VD-015', 'VD-023'],
    research: {
      agreement:
        'Frying tomato paste before blended tomatoes and reducing uncovered until oil breaks cleanly is the cornerstone of Ghanaian stew craft.',
      variations:
        'Fresh plum or Roma tomatoes are traditional in season; canned whole peeled tomatoes yield greater year-round consistency in northern diaspora kitchens. Roasting aromatics before blending builds deeper party-jollof character.',
      vaDunuChoice:
        'Modular unsalted-finish batch base using whole canned tomatoes + red bell pepper for reliable deep color and 8-cup make-ahead utility.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-004',
    slug: 'green-kpakpo-shito',
    title: 'Green Kpakpo Shito',
    localName: 'Kpakpo Shito',
    pronunciation: 'KPAH-kpoh SHEE-taw',
    language: 'Ga',
    descriptor: 'Fresh, sharp emerald green pepper sauce for grilled tilapia, chichinga, banku, and cookout tables.',
    family: 'Ghana Canon',
    part: 'Foundations',
    region: 'coastal-ga',
    regionLabel: 'Greater Accra & Coastal Ghana',
    hostingRole: 'Condiment',
    featuredImage: './images/dish-shito-foundations.jpg',
    
    baseServings: 16,
    yieldText: 'About 2 cups (475 ml)',
    activeMinutes: 15,
    totalMinutes: 50,
    heat: 'Medium-Hot',
    makeAhead: 'Best same day; up to 2 days chilled',
    allergens: 'None',
    promise:
      'Bright emerald green, intensely aromatic, salty, and distinctly hot, with enough lime to sharpen rich grilled fish and smoke without turning into a citrus salsa.',
    identityNote:
      'Named for the fragrant green kpakpo shito chile (Capsicum chinense) prized across Accra and Volta fish-grilling spots. Traditionally ground fresh in an asanka clay bowl; this house blender method preserves bright color and coarse texture for hosting.',
    ingredients: [
      {
        name: 'Green bell pepper',
        usAmount: 1,
        usUnit: 'medium',
        metricAmount: 180,
        metricUnit: 'g',
        prep: 'seeded and chopped',
        marketSection: 'Produce',
      },
      {
        name: 'Kpakpo shito peppers (or 2 to 3 green Scotch bonnets)',
        usAmount: 7,
        usUnit: 'peppers',
        metricAmount: 90,
        metricUnit: 'g',
        prep: 'stemmed',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I008',
        substitution: {
          preferred: 'Fresh green kpakpo shito peppers',
          acceptable: 'Unripe green Scotch bonnets or green habaneros',
          emergency: '2 green habaneros plus 2 green Thai bird’s eye or serrano chiles',
          impact: 'Loses a hint of kpakpo’s signature floral perfume while keeping vivid green heat.',
        },
      },
      {
        name: 'Yellow onion',
        usAmount: 0.5,
        usUnit: 'medium',
        metricAmount: 100,
        metricUnit: 'g',
        prep: 'chopped',
        marketSection: 'Produce',
      },
      {
        name: 'Fresh ginger',
        usAmount: 1,
        usUnit: 'inch piece',
        metricAmount: 25,
        metricUnit: 'g',
        prep: 'peeled',
        marketSection: 'Produce',
        pantryId: 'VD-I009',
      },
      {
        name: 'Garlic cloves',
        usAmount: 2,
        usUnit: 'cloves',
        metricAmount: 8,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Cilantro (fresh coriander) leaves and tender stems',
        usAmount: 0.33,
        usUnit: 'cup',
        metricAmount: 10,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Fresh lime juice, plus more to finish',
        usAmount: 2,
        usUnit: 'tbsp',
        metricAmount: 30,
        metricUnit: 'ml',
        marketSection: 'Produce',
      },
      {
        name: 'Neutral oil',
        usAmount: 3,
        usUnit: 'tbsp',
        metricAmount: 45,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt, plus more to taste',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 6,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        portionKey: 'water',
        name: 'Cold water, only as needed',
        usAmount: 2,
        usUnit: 'tbsp',
        metricAmount: 30,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Pulse to a bright coarse grind',
        instruction:
          'Blend green bell pepper, kpakpo shito chiles, onion, ginger, garlic, cilantro, lime juice, oil, salt, and {{water}} cold water until finely textured but not completely emulsified.',
        checkpoint: 'Vivid green and pours slowly off a spoon rather than sitting like stiff paste.',
      },
      {
        title: 'Rest 5 minutes and calibrate',
        instruction:
          'Taste after 5 minutes. Adjust salt first, then lime, then water. It should taste slightly bolder than seems necessary because it seasons starch and grilled fish.',
        timerMinutes: 5,
        timerLabel: 'Rest before tasting',
      },
      {
        title: 'Chill immediately',
        instruction:
          'Transfer to a clean covered jar and chill 30 minutes before final judgment so the emerald color stays brilliant.',
        timerMinutes: 30,
        timerLabel: 'Chill green pepper sauce',
      },
    ],
    checkpoints: [
      'Color: crisp vibrant emerald green, never olive-brown.',
      'Balance: aromatic chile heat lifted cleanly by salt and lime.',
      'Body: slow-pouring coarse emulsion.',
    ],
    holdingAndStorage:
      'Refrigerate immediately at 40 F (4 C) or below in a clean covered container and use within 2 days for peak color. At gatherings, set out a small service bowl (discard after 2 hours at room temperature, or 1 hour above 90 F / 32 C) and replenish from the chilled reserve.',
    failureModes: [
      {
        failure: 'Watery and flat',
        cause: 'Excess water or under-salted peppers',
        countermeasure: 'Blend in extra green bell pepper and onion; correct salt before adding more lime.',
      },
      {
        failure: 'Harsh raw-onion bite',
        cause: 'Onion proportion too aggressive',
        countermeasure: 'Soak chopped onion in cold water 10 minutes and drain well before blending.',
      },
      {
        failure: 'Color turns dull olive',
        cause: 'Warm blending friction or long warm holding',
        countermeasure: 'Use cold ingredients, pulse briefly, and chill immediately.',
      },
    ],
    pairings: ['VD-013', 'VD-024', 'VD-025', 'VD-031'],
    research: {
      agreement:
        'Green kpakpo shito pepper sauce is the essential crisp counterbalance to smoky banku and grilled tilapia.',
      variations:
        'Traditional Ga/Volta versions omit cilantro and grind kpakpo shito with onion, ginger, and salt in an asanka; some add parsley or basil.',
      vaDunuChoice:
        'Uses cold-blended green bell pepper for body and optional tender cilantro with lime for bright color stability at cookouts.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-006',
    slug: 'kelewele-spice-paste',
    title: 'Kelewele Spice Paste',
    descriptor: 'A vibrant fresh ginger, hwentia, clove, and Scotch bonnet paste that seasons ripe plantain before frying.',
    family: 'Ghana Canon',
    part: 'Foundations',
    region: 'national',
    regionLabel: 'National Street Food Standard',
    hostingRole: 'Foundation',
    featuredImage: './images/dish-kelewele-street.jpg',
    
    baseServings: 8,
    yieldText: 'About 100 g (enough for 4 ripe plantains)',
    activeMinutes: 10,
    totalMinutes: 10,
    heat: 'Medium-Hot',
    makeAhead: 'Up to 2 days chilled',
    allergens: 'None',
    promise:
      'Aggressively fragrant with fresh ginger, smoky hwentia, warm clove, nutmeg, and chile heat so every crisp piece of sweet fried plantain pops with spice.',
    identityNote:
      'Every street kelewele vendor in Accra and Kumasi guards a personal spice proportion. Va Dunu locks in fresh ginger and whole-pod hwentia (grains of Selim) as the aromatic heart.',
    ingredients: [
      {
        name: 'Fresh ginger',
        usAmount: 2,
        usUnit: 'inch piece',
        metricAmount: 50,
        metricUnit: 'g',
        prep: 'peeled and chopped',
        marketSection: 'Produce',
        pantryId: 'VD-I009',
      },
      {
        name: 'Yellow onion',
        usAmount: 0.25,
        usUnit: 'medium',
        metricAmount: 45,
        metricUnit: 'g',
        prep: 'chopped',
        marketSection: 'Produce',
      },
      {
        name: 'Scotch bonnet pepper',
        usAmount: 1,
        usUnit: 'pepper',
        metricAmount: 14,
        metricUnit: 'g',
        prep: 'stemmed (seed for milder heat)',
        marketSection: 'Produce',
        pantryId: 'VD-I007',
      },
      {
        name: 'Ground grains of Selim (hwentia), seeds discarded before grinding',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 2,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I025',
        substitution: {
          preferred: 'Dried hwentia (Xylopia aethiopica) husks toasted and ground',
          acceptable: '1/2 tsp ground aniseed + 1/2 tsp black pepper + pinch cardamom',
          emergency: '1/2 tsp five-spice powder (use half the quantity)',
          impact: 'Loses hwentia’s unique smoky-eucalyptus warmth, though ginger still leads.',
        },
      },
      {
        name: 'Ground cloves',
        usAmount: 0.5,
        usUnit: 'tsp',
        metricAmount: 1,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Ground nutmeg',
        usAmount: 0.5,
        usUnit: 'tsp',
        metricAmount: 1,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 6,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Water',
        usAmount: 2,
        usUnit: 'tbsp',
        metricAmount: 30,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Neutral oil',
        usAmount: 1,
        usUnit: 'tbsp',
        metricAmount: 15,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Blend to a clingy spice paste',
        instruction:
          'Blend ginger, onion, Scotch bonnet, ground hwentia, cloves, nutmeg, salt, water, and oil to a thick spoonable paste. Scrape the jar walls instead of adding extra water.',
        checkpoint: 'Clings tightly to the back of a spoon without dripping thin juice.',
      },
      {
        title: 'Pinhead taste check',
        instruction:
          'Taste a pinhead amount for salt and warm spice balance. It should taste sharply spiced before meeting sweet ripe plantains.',
      },
      {
        title: 'Use immediately or chill',
        instruction:
          'Use immediately on freshly cubed ripe plantain or refrigerate covered up to 2 days.',
      },
    ],
    checkpoints: [
      'Clings evenly to plantain without pooling liquid in the bowl.',
      'Ginger leads cleanly; cloves stay supportive rather than medicinal.',
    ],
    holdingAndStorage: 'Refrigerate covered up to 2 days. Stir before tossing with plantains.',
    failureModes: [
      {
        failure: 'Paste slides off plantains in hot oil',
        cause: 'Too much water added to blender',
        countermeasure: 'Reduce water to 1 tbsp and pat plantains dry before coating.',
      },
      {
        failure: 'Clove dominates the aroma',
        cause: 'Freshly ground cloves stronger than pre-ground',
        countermeasure: 'Cut clove to 1/4 tsp and increase fresh ginger slightly.',
      },
    ],
    pairings: ['VD-029'],
    research: {
      agreement:
        'Fresh ginger, hot chile, clove, nutmeg, and aniseed or hwentia define classic Ghanaian kelewele.',
      variations:
        'Some cooks rely purely on dry spices plus grated ginger; others blend onion and garlic into a wet marinade.',
      vaDunuChoice:
        'Low-moisture blended wet paste with 1 tbsp oil so spices caramelize cleanly on the plantain surface without splattering.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-007',
    slug: 'chichinga-seasoning-basting-oil',
    title: 'Chichinga Dry Seasoning and Basting Oil',
    localName: 'Suya / Kyinkyinga Spice',
    pronunciation: 'SOO-yah / chin-CHING-gah',
    language: 'Hausa / Northern',
    descriptor: 'A toasted peanut-forward, ginger-rich dry spice blend and clean basting oil for Ghana-style skewers.',
    family: 'Va Dunu Signature',
    part: 'Foundations',
    region: 'northern-savannah',
    regionLabel: 'Northern Zongo & Va Dunu Fire Table',
    hostingRole: 'Foundation',
    featuredImage: './images/dish-chichinga-fire.jpg',
    
    baseServings: 12,
    yieldText: 'About 1 cup dry spice + 3/4 cup basting oil',
    activeMinutes: 20,
    totalMinutes: 25,
    heat: 'Medium-Hot',
    makeAhead: 'Dry spice 2 weeks airtight; basting oil 3 days chilled',
    allergens: 'Peanuts',
    promise:
      'Nutty, warm with ginger, smoky-sweet with paprika, and crisp with cayenne heat that crusts onto beef, chicken, or mushrooms over glowing coals.',
    identityNote:
      'Known across Ghanaian night markets as chichinga or kyinkyinga spice, sharing West African kuli-kuli peanut spice roots with suya. Va Dunu calibrates peanut coarseness so it crusts without turning dusty or scorching over live fire.',
    ingredients: [
      {
        portionKey: 'peanuts',
        name: 'Dry-roasted unsalted peanuts',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 145,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I015',
      },
      {
        name: 'Ground ginger',
        usAmount: 2,
        usUnit: 'tbsp',
        metricAmount: 16,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Sweet paprika',
        usAmount: 1,
        usUnit: 'tbsp',
        metricAmount: 8,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Cayenne pepper, adjustable',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 5,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Garlic powder',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 6,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 8,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Ground black pepper',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 2,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Ground cloves',
        usAmount: 0.5,
        usUnit: 'tsp',
        metricAmount: 1,
        metricUnit: 'g',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
      {
        portionKey: 'oil',
        name: 'Neutral oil (for basting oil)',
        usAmount: 0.75,
        usUnit: 'cup',
        metricAmount: 180,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Pulse peanuts to a coarse meal',
        instruction:
          'Pulse dry-roasted peanuts in short bursts until they resemble coarse sand. Stop before they release oil and turn into peanut butter.',
        checkpoint: 'Dry, loose, fragrant peanut meal with no clumping.',
      },
      {
        title: 'Whisk the dry spice blend',
        instruction:
          'Whisk peanut meal with ground ginger, paprika, cayenne, garlic powder, salt, black pepper, and optional cloves. Sift only if large pieces block even coating.',
      },
      {
        title: 'Infuse clean basting oil',
        instruction:
          'For grilling service, whisk {{peanuts:0.3333}} of the dry spice blend into {{oil}} neutral oil. Rest 20 minutes and stir before basting. Never dip a raw-meat brush back into clean service oil.',
        timerMinutes: 20,
        timerLabel: 'Infuse basting oil',
      },
    ],
    checkpoints: [
      'Roasted peanut aroma leads cleanly without tasting raw or dusty.',
      'Basting oil coats skewers late in grilling without scorching.',
    ],
    holdingAndStorage:
      'Store dry spice blend airtight up to 2 weeks (refrigerate longer to preserve peanut freshness). Refrigerate unused clean basting oil at 40 F (4 C) or below within 2 hours (1 hour above 90 F / 32 C) and use within 3 days; discard any portion exposed to raw meat.',
    failureModes: [
      {
        failure: 'Peanuts turn pasty in processor',
        cause: 'Over-pulsed continuously',
        countermeasure: 'Pulse peanuts together with half the dry spices to absorb oil.',
      },
      {
        failure: 'Peanut coating burns on grill',
        cause: 'Basted too early over roaring flame',
        countermeasure: 'Apply basting oil only during the final 2 to 3 minutes over medium-hot coals.',
      },
    ],
    pairings: ['VD-031', 'VD-028'],
    research: {
      agreement:
        'Roasted groundnut meal, ginger, chile, and savory aromatics form the backbone of West African street kebab blends.',
      variations:
        'Traditional Ghanaian vendors often pound defatted peanut cake (kuli-kuli) with Maggi, prekese, or grains of paradise.',
      vaDunuChoice:
        'Uses accessible dry-roasted unsalted peanuts with crisp ginger and zero bouillon reliance so home cooks control salt precisely.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-008',
    slug: 'sobolo-concentrate',
    title: 'Sobolo Concentrate',
    localName: 'Sobolo',
    pronunciation: 'soh-BOH-loh',
    language: 'Hausa / Northern & National',
    descriptor: 'Intense ruby hibiscus, fresh ginger, pineapple, and warming-spice concentrate for drinks and cocktails.',
    family: 'Va Dunu Standard',
    part: 'Foundations',
    region: 'national',
    regionLabel: 'National Celebration Drink',
    hostingRole: 'Foundation',
    featuredImage: './images/dish-sobolo-bar.jpg',
    
    baseServings: 16,
    yieldText: 'About 8 cups concentrate (makes 16+ drinks)',
    activeMinutes: 25,
    totalMinutes: 150,
    heat: 'Mild',
    makeAhead: 'Make the same day and keep chilled; freeze surplus promptly',
    allergens: 'None',
    promise:
      'A vivid ruby concentrate bursting with tart hibiscus, unmistakable fresh ginger heat, lush pineapple roundness, and a restrained hwentia-clove finish designed to stay bright after dilution.',
    identityNote:
      'Sobolo is Ghana’s beloved hibiscus refresher served at street corners, church gatherings, and celebrations alike. Steeping hibiscus off the boil prevents harsh tannic bitterness while letting ginger and pineapple peels extract deeply.',
    ingredients: [
      {
        name: 'Dried hibiscus flowers (food-grade calyces)',
        usAmount: 2,
        usUnit: 'packed cups',
        metricAmount: 170,
        metricUnit: 'g',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I022',
      },
      {
        name: 'Filtered water',
        usAmount: 12,
        usUnit: 'cups',
        metricAmount: 2840,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fresh ginger',
        usAmount: 1.5,
        usUnit: 'cups',
        metricAmount: 225,
        metricUnit: 'g',
        prep: 'sliced or coarsely blended',
        marketSection: 'Produce',
        pantryId: 'VD-I009',
      },
      {
        name: 'Pineapple peel and core, well scrubbed',
        usAmount: 1,
        usUnit: 'pineapple worth',
        metricAmount: 500,
        metricUnit: 'g',
        marketSection: 'Produce',
      },
      {
        name: 'Whole cloves',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 4,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Grains of Selim (hwentia)',
        usAmount: 4,
        usUnit: 'pods',
        metricAmount: 3,
        metricUnit: 'g',
        prep: 'lightly crushed',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I025',
      },
      {
        name: 'Whole black peppercorns',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 3,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Whole Scotch bonnet pepper',
        usAmount: 0.5,
        usUnit: 'pepper',
        metricAmount: 7,
        metricUnit: 'g',
        prep: 'left whole for aromatic lift',
        optional: true,
        marketSection: 'Produce',
      },
      {
        name: 'Granulated sugar, starting amount',
        usAmount: 1.5,
        usUnit: 'cups',
        metricAmount: 300,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fresh lime juice, added after cooling',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 120,
        metricUnit: 'ml',
        marketSection: 'Produce',
      },
    ],
    method: [
      {
        title: 'Rinse the dried hibiscus quickly',
        instruction:
          'Place hibiscus calyces in a fine sieve and rinse briefly under cool water to remove surface dust; do not soak.',
      },
      {
        title: 'Simmer the ginger and botanical infusion',
        instruction:
          'Combine water, ginger, scrubbed pineapple peel and core, cloves, crushed hwentia, peppercorns, and optional whole chile in a large pot. Bring to a boil, reduce, and simmer 20 minutes.',
        timerMinutes: 20,
        timerLabel: 'Simmer sobolo aromatics',
      },
      {
        title: 'Steep hibiscus off the heat',
        instruction:
          'Turn off the burner, add rinsed hibiscus, cover tightly, and steep 30 minutes. Off-heat steeping captures deep ruby pigment without pulling bitter tannins.',
        checkpoint: 'Deep translucent garnet-ruby hue with bright floral tartness.',
        timerMinutes: 30,
        timerLabel: 'Off-heat hibiscus steep',
      },
      {
        title: 'Strain gently',
        instruction:
          'Pass through a fine-mesh sieve. Press only lightly; aggressive squeezing forces cloudy sediment and astringency into the liquid.',
      },
      {
        title: 'Sweeten while warm, brighten when cool',
        instruction:
          'Stir in sugar until dissolved; keep the concentrate intentionally tart. Cool rapidly, then stir in fresh lime juice. Chill completely before judging sweetness and dilution.',
      },
    ],
    checkpoints: [
      'Color: brilliant jewel ruby without muddy sediment.',
      'Aroma: bright ginger warmth backed by pineapple and delicate spice.',
      'Balance: purposefully too intense to drink straight before dilution.',
    ],
    downstreamUses: [
      {
        dish: 'Classic Sobolo',
        amount: '1 part concentrate + 1 part cold water',
        finish: 'Serve over separate fresh ice with lime wheel.',
      },
      {
        dish: 'Sparkling Sobolo',
        amount: '1 part concentrate + 1 1/2 parts sparkling water',
        finish: 'Pour over tall ice with fresh mint or pineapple wedge.',
      },
      {
        dish: 'Va Dunu Sobolo Margarita',
        amount: '3/4 to 1 oz concentrate per cocktail',
        finish: 'Balance against blanco tequila, fresh lime, and orange liqueur.',
      },
    ],
    holdingAndStorage:
      'Refrigerate promptly in clean covered containers. Keep the serving batch chilled and use the same day; freeze surplus promptly in measured portions. This homemade concentrate is not shelf-stable.',
    failureModes: [
      {
        failure: 'Bitter or chalky finish',
        cause: 'Hibiscus boiled hard or pressed aggressively through mesh',
        countermeasure: 'Steep strictly off heat and let drain by gravity.',
      },
      {
        failure: 'Flat after icing',
        cause: 'Diluted too weakly or under-gingered',
        countermeasure: 'Keep bulk ice out of the pitcher and grate 1 tbsp fresh ginger juice into the chilled batch.',
      },
    ],
    pairings: ['VD-035', 'VD-036'],
    research: {
      agreement:
        'Dried hibiscus calyces (Hibiscus sabdariffa), copious fresh ginger, pineapple, cloves, and hwentia form Ghana’s signature celebratory beverage.',
      variations:
        'Some households add negro pepper, star anise, Negro mint, or blend fresh pineapple flesh directly for a thicker street-style sobolo.',
      vaDunuChoice:
        'Uses scrubbed pineapple peels and core plus off-heat steeping for a crystal-clear ruby concentrate that powers both zero-proof service and cocktails.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-009',
    slug: 'party-jollof',
    title: 'Party Jollof',
    localName: 'Ghana Jollof',
    pronunciation: 'GAH-nah joh-LOFF',
    language: 'Wolof / Pan-West African',
    descriptor: 'Deep brick-orange savory rice baked in concentrated tomato stew so every grain stays separate and vibrant for crowds.',
    family: 'Va Dunu Standard',
    part: 'Rice & Beans',
    region: 'national',
    regionLabel: 'National Celebration Anchor',
    hostingRole: 'Anchor',
    featuredImage: './images/dish-party-jollof.jpg',
    
    baseServings: 12,
    yieldText: '12 generous servings (about 4.5 kg cooked)',
    activeMinutes: 35,
    totalMinutes: 105,
    heat: 'Medium',
    makeAhead: 'Best same day; tomato stew base made up to 3 days ahead',
    allergens: 'Check packaged stock, bouillon, and seasonings for allergens. Black Shito contains fish and shrimp when served with this dish, including in kit mode.',
    promise:
      'Richly glazed, deeply aromatic separate grains of Golden Sella rice carrying full roasted-tomato savory depth that holds cleanly for 90 minutes without turning gummy.',
    identityNote:
      'Ghanaian jollof favors aromatic jasmine or resilient Golden Sella basmati cooked directly inside a concentrated tomato-onion-ginger stew base. Va Dunu uses a covered oven finish for large-batch reliability so the host never fights scorched pot bottoms while guests arrive.',
    ingredients: [
      {
        name: 'Golden Sella basmati or parboiled long-grain rice',
        portionKey: 'rice',
        usAmount: 5,
        usUnit: 'cups',
        metricAmount: 1000,
        metricUnit: 'g',
        prep: 'rinsed until mostly clear and drained 15 minutes',
        marketSection: 'African & International Grocer',
        pantryId: 'VD-I021',
        substitution: {
          preferred: 'Golden Sella parboiled basmati (resilient for hosting)',
          acceptable: 'Parboiled long-grain rice or aged Thai jasmine (reduce liquid by 15%)',
          emergency: 'Standard long-grain white rice (check 10 minutes earlier)',
          impact: 'Jasmine yields beloved classic Ghanaian softness but requires tighter liquid control for crowds.',
        },
      },
      {
        name: 'VD-003 Ghana Tomato Stew Base',
        usAmount: 6,
        usUnit: 'cups',
        metricAmount: 1450,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-003',
      },
      {
        name: 'Low-sodium chicken stock or water, warmed',
        portionKey: 'stock',
        usAmount: 2.5,
        usUnit: 'cups',
        metricAmount: 600,
        metricUnit: 'ml',
        prep: 'reserve {{stock:0.2}} for adjusting the liquid level',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Neutral oil',
        usAmount: 0.33,
        usUnit: 'cup',
        metricAmount: 80,
        metricUnit: 'ml',
        prep: 'only if stew base is lean',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Dried thyme',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 6,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Bay leaves',
        usAmount: 3,
        usUnit: 'leaves',
        metricAmount: 3,
        metricUnit: 'leaves',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Ground white or black pepper',
        usAmount: 1,
        usUnit: 'tsp',
        metricAmount: 2,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt to start, adjusted for stock and base',
        usAmount: 2,
        usUnit: 'tsp',
        metricAmount: 12,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Red or yellow onion, thinly sliced',
        usAmount: 1,
        usUnit: 'medium',
        metricAmount: 150,
        metricUnit: 'g',
        prep: 'optional steam garnish at finish',
        optional: true,
        marketSection: 'Produce',
      },
    ],
    method: [
      {
        title: 'Heat oven and drain rice thoroughly',
        instruction:
          'Preheat oven to 350 F (177 C). Rinse Golden Sella rice in several changes of cool water until mostly clear, then drain thoroughly in a colander for 15 minutes. Do not soak.',
        timerMinutes: 15,
        timerLabel: 'Drain washed rice',
      },
      {
        title: 'Build and taste the simmering stew base',
        sensoryGuide: 'tomato',
        instruction:
          'In a heavy pot with a tight lid and room for the rice to expand, warm the optional neutral oil if your stew base looks lean, then bring the measured VD-003 Tomato Stew Base, {{stock:0.8}} hot stock, thyme, bay leaves, pepper, and starting salt to a steady simmer. Taste carefully: it must taste slightly saltier and bolder than finished rice.',
      },
      {
        title: 'Fold in rice once and calibrate liquid',
        instruction:
          'Stir in the drained rice evenly once so every grain coats in red stew. Liquid should sit right at or slightly below the rice surface. Add only enough of the reserved {{stock:0.2}} hot stock to reach that level.',
      },
      {
        title: 'Seal tightly and bake undisturbed',
        instruction:
          'Cover tightly with parchment or heavy foil pressed under the lid so steam cannot escape. Bake 35 minutes without peeking. Taste one grain from the center: if still firm and dry, sprinkle a little extra hot stock over the dry grains, reseal, and bake 10 minutes more.',
        checkpoint: 'Tender all the way through the core with zero chalky center and no standing moisture.',
        timerMinutes: 35,
        timerLabel: 'Covered oven jollof bake',
      },
      {
        title: 'Rest covered and fluff from edges',
        instruction:
          'Remove from oven and rest undisturbed, tightly covered, for 15 minutes (tuck optional sliced onions on top during the final 5 minutes if desired). Discard bay leaves and fluff gently from the outer edges inward.',
        timerMinutes: 15,
        timerLabel: 'Jollof covered rest',
      },
    ],
    checkpoints: [
      'Deep brick-orange color distributed uniformly across every grain.',
      'Individual resilient grains that never clump or smear.',
      'Rich savory tomato depth without raw paste tang.',
    ],
    holdingAndStorage:
      'For gatherings, keep the rice at 140 F (60 C) or hotter until serving. Divide leftovers into shallow containers and refrigerate promptly, ideally within 1 hour. Use within 24 hours or freeze once chilled. Reheat only once to 165 F (74 C) throughout.',
    failureModes: [
      {
        failure: 'Mushy rice',
        cause: 'Excess stock or under-reduced stew base',
        countermeasure: 'Spread onto a wide sheet pan in a 225 F oven for 10 minutes uncovered to flash off surface moisture.',
      },
      {
        failure: 'Hard center',
        cause: 'Loose lid seal let steam escape',
        countermeasure: 'Sprinkle a little extra hot stock evenly over the dry grains, reseal tightly with foil + lid, bake 10 minutes.',
      },
      {
        failure: 'Pale flavor',
        cause: 'Stew base under-fried or under-salted before rice went in',
        countermeasure: 'Fix VD-003 before combining; never dump raw curry powder onto finished rice.',
      },
    ],
    dependencies: ['VD-003', 'VD-002'],
    pairings: ['VD-001', 'VD-029', 'VD-031', 'VD-035'],
    research: {
      agreement:
        'Steaming rice inside deeply fried tomato stew with tight steam capture defines Ghanaian jollof across households.',
      variations:
        'Stovetop charcoal or gas cooks chase light toasted crust (kanzo) at the bottom; Ghanaian home cooks split between fragrant jasmine rice and party-resilient Golden Sella basmati.',
      vaDunuChoice:
        'Heavy covered Dutch oven bake guarantees consistent heat distribution for 12+ guests while keeping the host free to welcome visitors.',
      sources: ['Va Dunu Culinary Standards', 'Zoe Adjonyoh (Zoe’s Ghana Kitchen)'],
    },
  },
  {
    id: 'VD-029',
    slug: 'kelewele',
    title: 'Kelewele',
    localName: 'Kelewele',
    pronunciation: 'keh-leh-WEH-leh',
    language: 'Ga',
    descriptor: 'Sweet, fiery, ginger-spiced fried ripe plantain cubes with crisp mahogany edges, served warm with roasted peanuts.',
    family: 'Ghana Canon',
    part: 'Street Food & Sweets',
    region: 'coastal-ga',
    regionLabel: 'Accra Night Market & National',
    hostingRole: 'Arrival Bite',
    featuredImage: './images/dish-kelewele-street.jpg',
    
    baseServings: 8,
    yieldText: '8 generous side servings or 12 arrival tasting portions',
    activeMinutes: 25,
    totalMinutes: 45,
    heat: 'Medium-Hot',
    makeAhead: 'Season 20 min ahead; fry within 30 to 45 min of arrival',
    allergens: 'Peanuts if served with the optional roasted peanuts; check packaged spice and oil labels.',
    promise:
      'Caramelized deep-mahogany edges giving way to tender sweet plantain centers perfumed with fresh ginger, smoky hwentia, clove, and Scotch bonnet heat.',
    identityNote:
      'One of Ghana’s greatest evening street foods, sold steaming hot from roadside cauldrons paired with crisp dry-roasted peanuts (nkate). In Va Dunu playbooks, kelewele serves as the ultimate arrival bite while the live fire finishes.',
    ingredients: [
      {
        name: 'Ripe yellow plantains with black speckles, still firm',
        usAmount: 4,
        usUnit: 'medium',
        metricAmount: 900,
        metricUnit: 'g',
        prep: 'peel and cut into 3/4-inch diagonal chunks or cubes',
        marketSection: 'Produce',
        pantryId: 'VD-I010',
      },
      {
        name: 'VD-006 Kelewele Spice Paste',
        usAmount: 1,
        usUnit: 'batch',
        metricAmount: 95,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-006',
      },
      {
        name: 'Neutral frying oil (for 2 inches depth)',
        usAmount: 5,
        usUnit: 'cups',
        metricAmount: 1200,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fine salt',
        usAmount: 0.5,
        usUnit: 'tsp',
        metricAmount: 3,
        metricUnit: 'g',
        prep: 'only if needed after tasting hot batch',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Dry-roasted peanuts',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 140,
        metricUnit: 'g',
        prep: 'for traditional serving alongside',
        optional: true,
        marketSection: 'Supermarket Pantry',
        pantryId: 'VD-I015',
      },
    ],
    method: [
      {
        title: 'Cut uniform cubes',
        sensoryGuide: 'plantain',
        instruction:
          'Peel firm-ripe speckled plantains and slice into uniform 3/4-inch diagonal chunks or cubes so every piece browns at the exact same speed.',
      },
      {
        title: 'Coat briefly while oil heats',
        instruction:
          'Toss plantains evenly with VD-006 Kelewele Spice Paste. Rest 15 to 20 minutes while oil heats to 350 F (177 C); do not let plantains sit long enough to weep liquid.',
        timerMinutes: 15,
        timerLabel: 'Season plantains while oil heats',
      },
      {
        title: 'Fry in uncrowded batches',
        instruction:
          'Maintain oil near 350 F (177 C). Fry in single-layer batches, turning gently, until deep mahogany at the caramelized edges and tender inside, 3 to 5 minutes. Return oil to temperature between batches.',
        checkpoint: 'Deep chestnut-mahogany edges and fragrant ginger aroma with no black scorching.',
        timerMinutes: 4,
        timerLabel: 'Fry kelewele batch',
      },
      {
        title: 'Drain on a wire rack, never paper towels',
        instruction:
          'Lift onto a wire rack over a sheet pan in a single layer so trapped steam cannot soften the crust. Taste before adjusting salt and serve warm with roasted peanuts.',
      },
    ],
    checkpoints: [
      'Edges are deeply caramelized and crisp rather than pale yellow or burnt black.',
      'Centers yield cleanly without mushiness.',
      'Zero greasy oil sheen after wire-rack draining.',
    ],
    holdingAndStorage:
      'For cookouts, finish frying 20 to 30 minutes before arrival. Hold uncovered on wire racks in a 200 F (93 C) oven for up to 30 minutes. Never stack or seal with foil.',
    failureModes: [
      {
        failure: 'Burned outside, firm inside',
        cause: 'Oil hotter than 360 F or chunks cut too thick',
        countermeasure: 'Lower oil to 340 to 350 F and standardize 3/4-inch cuts.',
      },
      {
        failure: 'Greasy and soggy',
        cause: 'Cool oil or crowded pot',
        countermeasure: 'Fry smaller batches and verify oil returns to 350 F before next drop.',
      },
      {
        failure: 'Mushy texture',
        cause: 'Overripe black plantains or overly long marinade rest',
        countermeasure: 'Select yellow fruit with moderate speckles that still feels firm to thumb pressure.',
      },
    ],
    dependencies: ['VD-006'],
    pairings: ['VD-009', 'VD-012', 'VD-035'],
    research: {
      agreement:
        'Firm-ripe speckled plantains tossed in ginger-clove-pepper spice and deep-fried to mahogany crispness with roasted peanuts.',
      variations:
        'Some cooks cut long strips, others bite-sized cubes; street vendors sometimes add crushed aniseed or calabash nutmeg (awerewa / wedeaba in Twi, ayiku in Ewe).',
      vaDunuChoice:
        '3/4-inch chunks drained strictly on wire racks for maximum crispness during 30-minute party arrival holds.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-031',
    slug: 'chichinga-skewers',
    title: 'Beef and Mushroom Chichinga',
    localName: 'Kyinkyinga / Chichinga',
    pronunciation: 'chin-CHING-gah / chee-CHING-gah',
    language: 'Hausa / Northern & National',
    descriptor: 'Charred Ghana-style peanut-spiced beef and mushroom skewers threaded with sweet onion and bell pepper.',
    family: 'Va Dunu Standard',
    part: 'Fire Table',
    region: 'northern-savannah',
    regionLabel: 'Zongo Street Grill & Va Dunu Fire Table',
    hostingRole: 'Hero',
    featuredImage: './images/dish-chichinga-fire.jpg',
    
    baseServings: 10,
    yieldText: '24 skewers (8 to 12 servings)',
    activeMinutes: 35,
    totalMinutes: 120,
    heat: 'Medium-Hot',
    makeAhead: 'Skewer up to 8 hours ahead chilled; grill live at arrival',
    allergens: 'Peanuts (and fish/crustacean shellfish if served with Black Shito, including in kit mode)',
    liveFire: true,
    promise:
      'Blistered, smoky beef and meaty mushrooms wrapped in a crisp toasted peanut-ginger crust, built to serve as the single dramatic live-fire hero of a Ghana cookout.',
    identityNote:
      'Ghana’s iconic charcoal-grilled street kebab. Skipping acidic marinades preserves firm seared beef texture and lets the dry toasted peanut-ginger seasoning form an unmistakable crust.',
    ingredients: [
      {
        name: 'Beef sirloin or tri-tip',
        usAmount: 3,
        usUnit: 'lb',
        metricAmount: 1360,
        metricUnit: 'g',
        prep: 'cut into uniform 1-inch cubes',
        marketSection: 'Butcher & Fishmonger',
      },
      {
        name: 'Cremini or king oyster mushrooms (for plant-forward skewers)',
        usAmount: 1.5,
        usUnit: 'lb',
        metricAmount: 680,
        metricUnit: 'g',
        prep: 'cleaned and halved if large',
        optional: true,
        marketSection: 'Produce',
      },
      {
        name: 'Red onion',
        usAmount: 1,
        usUnit: 'large',
        metricAmount: 250,
        metricUnit: 'g',
        prep: 'cut into 1-inch petals',
        marketSection: 'Produce',
      },
      {
        name: 'Bell peppers (red and green)',
        usAmount: 2,
        usUnit: 'large',
        metricAmount: 300,
        metricUnit: 'g',
        prep: 'cut into 1-inch squares',
        marketSection: 'Produce',
      },
      {
        name: 'VD-007 Chichinga Dry Seasoning, divided',
        portionKey: 'seasoning',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 60,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-007',
      },
      {
        name: 'VD-007 Clean Chichinga Basting Oil',
        usAmount: 0.33,
        usUnit: 'cup',
        metricAmount: 80,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-007',
      },
      {
        name: 'Neutral oil for initial coating',
        usAmount: 2,
        usUnit: 'tbsp',
        metricAmount: 30,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: '10- to 12-inch skewers (soak wooden skewers 30 min)',
        usAmount: 24,
        usUnit: 'skewers',
        metricAmount: 24,
        metricUnit: 'skewers',
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Dry-rub beef without acid',
        instruction:
          'Toss beef cubes with neutral oil and {{seasoning:0.666667}} VD-007 dry seasoning. Chill 1 to 4 hours. Avoid acidic marinades so beef sears crisply instead of steaming.',
        timerMinutes: 60,
        timerLabel: 'Chill seasoned beef',
      },
      {
        title: 'Thread with airflow gaps',
        instruction:
          'Thread beef, red onion petals, and bell peppers onto skewers. Put mushrooms on separate skewers, using clean tools that have not touched raw beef. Leave small gaps between pieces for even cooking.',
      },
      {
        title: 'Sear over a two-zone charcoal fire',
        sensoryGuide: 'fire',
        instruction:
          'Build mature coals on one side of the grill (hot direct zone) and leave the opposite side open (safe cool zone). Oil the grate cleanly. Grill over direct heat, turning every 2 minutes. Start checking at 7 minutes. Cook until the center of the thickest beef piece reaches at least 145 F (63 C) on a food thermometer. Grill the separate mushroom skewers until browned and tender.',
        checkpoint: 'Blistered aromatic crust with charred onion edges and juicy centers.',
        timerMinutes: 8,
        timerLabel: 'Grill chichinga wave',
      },
      {
        title: 'Late baste and rest',
        instruction:
          'Brush lightly with clean basting oil strictly during the final 2 to 3 minutes. Transfer the cooked skewers to a clean platter. Dust sparingly with unused dry seasoning and rest the beef at least 3 minutes before serving (the timer allows 5).',
        timerMinutes: 5,
        timerLabel: 'Rest grilled skewers',
      },
    ],
    checkpoints: [
      'Crisp charred spice crust without blackened bitterness.',
      'Separate raw and cooked tongs, trays, and basting oil maintained throughout.',
    ],
    holdingAndStorage:
      'Keep raw skewers chilled at or below 40 F (4 C) until grilling wave. Grill in waves as guests arrive so skewers hit the platter sizzling. Pack leftovers chilled within 2 hours.',
    failureModes: [
      {
        failure: 'Tough, gray beef',
        cause: 'Pieces packed too tightly on skewer or grill coals too cool',
        countermeasure: 'Leave 1/8-inch spacing and wait until charcoal glows white-hot.',
      },
      {
        failure: 'Scorched peanut crust',
        cause: 'Basted with peanut oil too early over flare-ups',
        countermeasure: 'Move instantly to the cool zone and baste only in final 2 minutes.',
      },
    ],
    dependencies: ['VD-007'],
    pairings: ['VD-009', 'VD-004', 'VD-001', 'VD-035'],
    research: {
      agreement:
        'Charcoal-seared skewered beef threaded with onion and bell pepper dusted in peanut-ginger spice is Ghana’s premier evening grill dish.',
      variations:
        'Street stalls grill thin ribbon-sliced beef folded onto skewers with beef fat; home cookouts use 1-inch sirloin cubes for reliable tenderness.',
      vaDunuChoice:
        'Two-zone charcoal protocol with dedicated mushroom skewers so every guest shares the live-fire centerpiece.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-035',
    slug: 'classic-sobolo',
    title: 'Classic Sobolo',
    localName: 'Sobolo',
    pronunciation: 'soh-BOH-loh',
    language: 'Hausa / Northern & National',
    descriptor: 'Chilled ruby hibiscus, ginger, pineapple, and lime refresher calibrated straight from VD-008 concentrate.',
    family: 'Ghana Canon',
    part: 'The Bar',
    region: 'national',
    regionLabel: 'National Zero-Proof Welcome',
    hostingRole: 'Zero-Proof Drink',
    featuredImage: './images/dish-sobolo-bar.jpg',
    
    baseServings: 12,
    yieldText: '12 servings (about 3 L)',
    activeMinutes: 10,
    totalMinutes: 40,
    heat: 'Mild',
    makeAhead: 'Dilute chilled concentrate on the day of serving; freeze surplus concentrate cleanly',
    allergens: 'None',
    promise:
      'Crisp, jewel-red, refreshingly tart, and warmly gingered so every guest receives a complete celebratory welcome drink from the moment the door opens.',
    identityNote:
      'Part VII of Va Dunu begins with Zero-Proof First: every gathering deserves an intentional nonalcoholic signature drink rather than an afterthought.',
    ingredients: [
      {
        name: 'VD-008 Sobolo Concentrate, fully chilled',
        usAmount: 6,
        usUnit: 'cups',
        metricAmount: 1450,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-008',
      },
      {
        name: 'Cold filtered water',
        usAmount: 6,
        usUnit: 'cups',
        metricAmount: 1450,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fresh lime juice, to taste',
        portionKey: 'lime',
        usAmount: 0.5,
        usUnit: 'cup',
        metricAmount: 120,
        metricUnit: 'ml',
        prep: 'start with {{lime:0.666667}} and adjust',
        marketSection: 'Produce',
      },
      {
        name: 'Simple syrup or sugar',
        usAmount: null,
        usUnit: 'as needed',
        metricAmount: null,
        metricUnit: 'as needed',
        prep: 'only if chilled batch tests too tart',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fresh ice for service (kept separate from pitcher)',
        usAmount: 3,
        usUnit: 'cups',
        metricAmount: 450,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Lime wheels and pineapple spears',
        usAmount: 1,
        usUnit: 'set',
        metricAmount: 1,
        metricUnit: 'set',
        optional: true,
        marketSection: 'Produce',
      },
    ],
    method: [
      {
        title: 'Build the 1:1 chilled base',
        instruction:
          'Combine equal parts fully chilled VD-008 Sobolo Concentrate and cold filtered water. Stir in {{lime:0.666667}} fresh lime juice and taste cold.',
      },
      {
        title: 'Calibrate in strict order',
        sensoryGuide: 'sobolo',
        instruction:
          'Adjust in exact sequence: cold water for strength first, fresh lime juice for brightness second, and optional simple syrup or sugar last. Record your preferred ratio so future gatherings repeat effortlessly.',
      },
      {
        title: 'Serve over separate ice',
        instruction:
          'Keep bulk ice out of the dispenser so the final glass tastes just as vibrant as the first. Pour over fresh ice with lime or pineapple garnish.',
      },
    ],
    checkpoints: [
      'Tastes bright and brisk cold, never syrupy or watered down.',
      'Distinctive ginger warmth lingers cleanly after the tart hibiscus finish.',
    ],
    holdingAndStorage:
      'Keep refrigerated at or below 40 F (4 C) and serve the same day; chill the dispenser vessel before pouring, and freeze any surplus VD-008 concentrate promptly.',
    failureModes: [
      {
        failure: 'Watery halfway through the cookout',
        cause: 'Bulk ice dumped directly into dispenser',
        countermeasure: 'Always station an ice bucket beside a chilled, undiluted dispenser.',
      },
    ],
    dependencies: ['VD-008'],
    pairings: ['VD-029', 'VD-031', 'VD-009'],
    research: {
      agreement:
        'Chilled spiced hibiscus-ginger drink is Ghana’s universal nonalcoholic hospitality pour.',
      variations:
        'Served still, sparkling, or infused with crushed fresh pineapple juice.',
      vaDunuChoice:
        'Standardized 1:1 concentrate dilution with separate ice bucket discipline for consistent party pours.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
  {
    id: 'VD-036',
    slug: 'sobolo-margarita',
    title: 'Va Dunu Sobolo Margarita',
    descriptor: 'A tart ruby hibiscus-ginger margarita engineered for calm, pre-batched cookout service.',
    family: 'Va Dunu Signature',
    part: 'The Bar',
    region: 'global-hub',
    regionLabel: 'The Va Dunu Bar',
    hostingRole: 'Cocktail',
    featuredImage: './images/dish-sobolo-bar.jpg',
    
    baseServings: 12,
    yieldText: '12 cocktails (4 oz pours)',
    activeMinutes: 15,
    totalMinutes: 135,
    heat: 'Mild',
    makeAhead: 'Batch on the day of serving and chill at least 2 hours',
    allergens: 'None',
    promise:
      'Crisp agave spirit lifted by tart ruby hibiscus, fresh ginger warmth, bright lime, and a clean half-rim of lime salt with zero shaker bottleneck during dinner.',
    identityNote:
      'Designed specifically around Principle VD-P003 (the host must remain present): pre-batched and pre-diluted so pouring a memorable Ghanaian-accented cocktail takes ten seconds.',
    ingredients: [
      {
        name: 'Blanco tequila (100% agave)',
        usAmount: 3,
        usUnit: 'cups',
        metricAmount: 720,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'VD-008 Sobolo Concentrate',
        usAmount: 1.5,
        usUnit: 'cups',
        metricAmount: 360,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
        dependencyRecipeId: 'VD-008',
      },
      {
        name: 'Fresh lime juice',
        usAmount: 1.5,
        usUnit: 'cups',
        metricAmount: 360,
        metricUnit: 'ml',
        marketSection: 'Produce',
      },
      {
        name: 'Orange liqueur (Cointreau or triple sec)',
        usAmount: 0.75,
        usUnit: 'cup',
        metricAmount: 180,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Cold filtered water (pre-dilution)',
        usAmount: 1,
        usUnit: 'cup',
        metricAmount: 240,
        metricUnit: 'ml',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Agave syrup',
        usAmount: 0.25,
        usUnit: 'cup',
        metricAmount: 60,
        metricUnit: 'ml',
        prep: 'optional; add only after chilling and tasting',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Fresh ice for serving (kept separate from carafe)',
        usAmount: 3,
        usUnit: 'cups',
        metricAmount: 450,
        metricUnit: 'g',
        marketSection: 'Supermarket Pantry',
      },
      {
        name: 'Flaky lime salt for glass half-rims',
        usAmount: null,
        usUnit: 'as needed',
        metricAmount: null,
        metricUnit: 'as needed',
        optional: true,
        marketSection: 'Supermarket Pantry',
      },
    ],
    method: [
      {
        title: 'Batch and chill completely',
        instruction:
          'Combine blanco tequila, VD-008 Sobolo Concentrate, fresh lime juice, orange liqueur, and cold filtered water in a clearly labeled glass carafe. Chill at least 2 hours.',
        timerMinutes: 120,
        timerLabel: 'Chill batched cocktail',
      },
      {
        title: 'Taste a 3-oz sample over ice',
        instruction:
          'Pour a small sample over fresh ice before adjusting. Stir in agave syrup only if the chilled drink tastes overly sharp.',
      },
      {
        title: 'Serve 4-oz pours cleanly',
        instruction:
          'Offer glasses with a crisp half-rim of flaky lime salt. Pour 4 ounces over fresh ice. Keep the carafe strictly refrigerated and clearly separated from zero-proof Classic Sobolo.',
      },
    ],
    checkpoints: [
      'Bright ruby clarity, crisp tart balance, and clean ginger finish.',
      'Clearly labeled and physically separated from alcohol-free Classic Sobolo.',
    ],
    holdingAndStorage:
      'Batch on the day of serving, keep refrigerated at or below 40 F (4 C), and serve the same day; never store service ice inside the batch. Serve alongside a full meal, keep zero-proof Classic Sobolo and cold water prominent, and label the alcoholic carafe clearly.',
    failureModes: [
      {
        failure: 'Tastes hot or boozy',
        cause: 'Not chilled deeply enough or pre-dilution water omitted',
        countermeasure: 'Verify 240 ml cold water was included and chill carafe down to 36 to 40 F.',
      },
    ],
    dependencies: ['VD-008'],
    pairings: ['VD-031', 'VD-029', 'VD-009'],
    research: {
      agreement:
        'Hibiscus and fresh ginger pair seamlessly with agave spirits and citrus.',
      variations:
        'Can swap blanco tequila for mezcal (splitting 50/50) for smoky evening service.',
      vaDunuChoice:
        'Pre-batched, pre-diluted 4-oz standard pour eliminating host bartending bottlenecks.',
      sources: ['Va Dunu Culinary Standards'],
    },
  },
];
