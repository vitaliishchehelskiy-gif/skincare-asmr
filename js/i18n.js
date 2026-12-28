// All UI strings. Add a language by adding a dictionary with the same keys.
window.SA = window.SA || {};

SA.I18N = {
  en: {
    play: 'Play', loading: 'Loading…', level: 'LV', bonus: 'Bonus', soon: 'Soon',
    claim: 'Claim', style: 'Style', skip: 'Skip', done: 'Done', buy: 'Buy', owned: 'Owned',
    next: 'Next', replay: 'Replay', menu: 'Menu', resume: 'Resume', restart: 'Restart',
    paused: 'Paused', settings: 'Settings', sound: 'Sound', credits: 'Piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0', music: 'Music',
    sfxVol: 'Sound effects', musicVol: 'Music', graphics: 'Graphics', gfx_low: 'Low', gfx_mid: 'Medium', gfx_high: 'High',
    allDone: 'That was the last client, every level is done! New ones are on the way.',
    toolOffset: 'Tool above finger', language: 'Language', on: 'On', off: 'Off', close: 'Close',
    before: 'Before', after: 'After', loadFail: 'Could not load the client. Try again?', retry: 'Try again', glowUp: 'Glow up!', levelDone: 'Level complete',
    unlockTitle: 'Unlock level {n}?', unlock: 'Unlock', needCoins: 'Need {n} more coins',
    chestTitle: 'Free gift!', chestText: 'You got {n} coins', ok: 'Nice!',
    adDouble: 'double coins, +{n}', adUnlock: 'unlock', watchAd: 'Watch ad', getFree: 'get it free', skipFree: 'skip for free', chestWait: 'Your next gift is on the way, come back when the timer runs out.', sound: 'Sound', credits: 'Piano: Salamander Grand Piano by Alexander Holm, CC BY 3.0', adFail: 'Ad is not available right now', chestAdText: 'Open the gift now by watching a short ad?', openNow: 'open now', later: 'Later', free: 'Free',
    skipTitle: 'Skip this step?', skipText: 'Costs {n} coins', cancel: 'Cancel',
    cat_lips: 'Lips', cat_blush: 'Blush', cat_shadow: 'Shadow', cat_liner: 'Liner', cat_lashes: 'Lashes', cat_glow: 'Glow', cat_sticker: 'Stickers',
    cat_hairdo: 'Hairstyle', cat_top: 'Outfit', cat_acc: 'Jewelry',
    styleTitle: 'Pick your style', none: 'None', gentle: 'Gentle',
    gentleTip: 'Slow, soft moves = more stars',
    clients: {
      mia:  ['Mia',  'Sleepover chaos! My friends drew all over my face…'],
      zoe:  ['Zoe',  'Glitter party last night. It’s EVERYWHERE.'],
      ava:  ['Ava',  'Beach day! Sand, sun… and a little sunburn.'],
      nora: ['Nora', 'Muddy mountain hike. Worth it, but help!'],
      lily: ['Lily', 'Got caught in the rain. Mascara meltdown!'],
      emma: ['Emma', 'Windy bike ride… my hair is one big knot!'],
      sofia:['Sofia','Big date tonight! Make me glam, please~'],
      mila: ['Mila', 'Birthday party in an hour! Curls and a cute outfit?'],
      yuna: ['Yuna', 'A whole spa day just for my hair. Treat me!'],
      ivy:  ['Ivy',  'It’s prom night! Hair, makeup, dress — everything!'],
    },
    react: {
      good:  ['Ahh~', 'So nice…', 'Mmm~', 'Feels amazing', 'So relaxing'],
      rough: ['Gently!', 'Ouch, softer~', 'Easy there!'],
      pluck: ['Eep!', 'Ow!', 'Tiny ouch!'],
      cool:  ['So cool~', 'Refreshing!', 'Ahh, chilly!'],
      done:  ['Wow!', 'Love it!', 'Glowing!', 'Perfect!'],
      idle:  ['Zzz…', 'So sleepy~'],
      warm:  ['So warm~', 'Cozy…', 'Mmm, fluffy!'],
    },
    steps: {
      pad:        ['Wipe away the mess', 'Sweep the cotton pad over every mark.'],
      foam:       ['Make a little foam', 'Rub gentle circles to lather up.'],
      scrub:      ['Gentle scrub', 'Slow circles to polish the skin.'],
      rinse:      ['Rinse it off', 'Wipe the sponge over the foam.'],
      maskApply:  ['Mask time', 'Brush the mask evenly over the face.'],
      maskRemove: ['Wipe the mask', 'Clean the clay off with the sponge.'],
      aloe:       ['Cool aloe gel', 'Spread aloe over the sunburn.'],
      toner:      ['Pat the toner', 'Tap each glowing drop.'],
      pat:        ['Pat pat essence', 'Tap the drops to sink them in.'],
      pluck:      ['Tidy the brows', 'Grab each stray hair and pull it away.'],
      peel:       ['Peel it off!', 'Grab the edge at the chin and pull up slowly.'],
      cucumber:   ['Cucumber break', 'Drag the slices onto the eyes.'],
      patches:    ['Gold eye patches', 'Drag the patches under the eyes.'],
      guasha:     ['Gua sha massage', 'Glide the stone along the arrows.'],
      style:      ['Final touch', 'Choose makeup and stickers.'],
      wetHair:    ['Wet the hair', 'Move the shower head over all the hair.'],
      shampoo:    ['Shampoo time', 'Massage the hair in slow circles.'],
      rinseHair:  ['Rinse the shampoo', 'Wash every bubble away.'],
      dryHair:    ['Blow-dry', 'Sweep the warm dryer over the wet hair.'],
      comb:       ['Brush it out', 'Comb DOWN through every knot.'],
      curl:       ['Soft curls', 'Glide the curling iron along the lines.'],
      spray:      ['Hairspray', 'Tap the sparkles to set the style.'],
      hairdo:     ['New hairstyle', 'Pick a hairstyle she will love.'],
      foundation: ['Foundation', 'Blend it evenly with the sponge.'],
      eyeshadow:  ['Eyeshadow', 'Brush colour over both eyelids.'],
      blushOn:    ['Blush', 'Sweep the cheeks softly.'],
      lipstick:   ['Lipstick', 'Colour in the lips carefully.'],
      outfit:     ['Dress up', 'Choose an outfit and jewelry.'],
      sort:       ['Tidy the shelves', 'Drag each product onto its matching shelf.'],
      dress:      ['Dress her up', 'Drag the outfit you like onto her.'],
      jewels:     ['Jewelry', 'Put each piece where it belongs.'],
      bodyFoam:   ['Shoulder wash', 'Lather the shoulders in gentle circles.'],
      bodyRinse:  ['Rinse the shoulders', 'Wash all the foam away.'],
    },
    stories: {
      doodle:   ['My little brother drew on me while I napped!', 'Face-paint party went wild…', 'Marker fight at school. I lost.'],
      glitter:  ['Disco night! Glitter in places I can’t explain.', 'Craft day exploded on my face.', 'Concert sparkles everywhere!'],
      sand:     ['Back from the sea, salty and sunburnt.', 'Volleyball on the beach all day!', 'Desert trip. Sand. Everywhere.'],
      mud:      ['Mud run finished! Now I need you.', 'Helped in the garden all day.', 'Forest hike in the rain. Oops.'],
      mascara:  ['Sad movie night… mascara everywhere.', 'Laughed so hard my makeup ran!', 'Caught in a storm on my way here!'],
      shelf:    ['Your shelves are a mess! Tidy up, then my turn.', 'Tidy the salon first, I can wait~', 'Whoa, who dropped all the products?'],
      hairwash: ['Wind, rain and a hoodie — my hair is chaos.', 'Swimming pool hair. Help!', 'I slept on wet hair. Big mistake.'],
      makeup:   ['First day at a new job. Make me shine!', 'Photo shoot today! Glam me up.', 'Dinner with friends tonight~'],
      party:    ['Dance party tonight! Curls and sparkle?', 'My best friend’s birthday! Make me cute.', 'Karaoke night — I want big hair!'],
      fullspa:  ['Camping trip is over. Wash ALL of me, please!', 'Paintball day. I’m covered head to toe.', 'Farm weekend! I need the full spa.'],
      dressup:  ['Big interview tomorrow. Outfit help?', 'Going to a fancy café. Dress me up!', 'Family photo day! Hair and outfit.'],
      glam:     ['Red carpet tonight! Tidy up and full glam!', 'Wedding guest look, please — everything!', 'Fashion week! Make me a star.'],
    },
  },
  ru: {
    play: 'Играть', loading: 'Загрузка…', level: 'УР', bonus: 'Бонус', soon: 'Скоро',
    claim: 'Забрать', style: 'Стиль', skip: 'Пропуск', done: 'Готово', buy: 'Купить', owned: 'Есть',
    next: 'Далее', replay: 'Повтор', menu: 'Меню', resume: 'Продолжить', restart: 'Заново',
    paused: 'Пауза', settings: 'Настройки', sound: 'Звук', credits: 'Рояль: Salamander Grand Piano, Alexander Holm, CC BY 3.0', music: 'Музыка',
    sfxVol: 'Звуки', musicVol: 'Музыка', graphics: 'Графика', gfx_low: 'Низкая', gfx_mid: 'Средняя', gfx_high: 'Высокая',
    allDone: 'Это была последняя клиентка — все уровни пройдены! Новые скоро появятся.',
    toolOffset: 'Инструмент над пальцем', language: 'Язык', on: 'Вкл', off: 'Выкл', close: 'Закрыть',
    before: 'До', after: 'После', loadFail: 'Не удалось загрузить клиентку. Попробовать ещё раз?', retry: 'Ещё раз', glowUp: 'Сияние!', levelDone: 'Уровень пройден',
    unlockTitle: 'Открыть уровень {n}?', unlock: 'Открыть', needCoins: 'Не хватает {n} монет',
    chestTitle: 'Подарок!', chestText: 'Вы получили {n} монет', ok: 'Ура!',
    adDouble: 'удвоить монеты, +{n}', adUnlock: 'открыть', watchAd: 'Смотреть рекламу', getFree: 'получить бесплатно', skipFree: 'пропустить бесплатно', chestWait: 'Следующий подарок уже в пути, загляните, когда закончится таймер.', sound: 'Звук', credits: 'Рояль: Salamander Grand Piano, Alexander Holm, CC BY 3.0', adFail: 'Реклама сейчас недоступна', chestAdText: 'Открыть подарок сейчас за короткую рекламу?', openNow: 'открыть сейчас', later: 'Позже', free: 'Бесплатно',
    skipTitle: 'Пропустить шаг?', skipText: 'Стоит {n} монет', cancel: 'Отмена',
    cat_lips: 'Губы', cat_blush: 'Румяна', cat_shadow: 'Тени', cat_liner: 'Подводка', cat_lashes: 'Ресницы', cat_glow: 'Хайлайтер', cat_sticker: 'Стикеры',
    cat_hairdo: 'Причёска', cat_top: 'Одежда', cat_acc: 'Украшения',
    styleTitle: 'Выбери стиль', none: 'Нет', gentle: 'Нежность',
    gentleTip: 'Медленно и мягко = больше звёзд',
    clients: {
      mia:  ['Мия',  'Ночёвка у подруг! Они разрисовали мне всё лицо…'],
      zoe:  ['Зоя',  'Вчера была глиттер-вечеринка. Блёстки ВЕЗДЕ.'],
      ava:  ['Ава',  'День на пляже! Песок, солнце… и немного ожога.'],
      nora: ['Нора', 'Поход в горы по грязи. Было круто, но помоги!'],
      lily: ['Лили', 'Попала под дождь. Тушь потекла!'],
      emma: ['Эмма', 'Каталась на велике против ветра… волосы — один колтун!'],
      sofia:['София','Вечером свидание! Сделай мне красивый макияж~'],
      mila: ['Мила', 'Через час день рождения! Локоны и милый наряд?'],
      yuna: ['Юна', 'Целый спа-день для моих волос. Побалуй меня!'],
      ivy:  ['Айви', 'Сегодня выпускной! Причёска, макияж, платье — всё!'],
    },
    react: {
      good:  ['Ааах~', 'Как приятно…', 'Ммм~', 'Чудесно', 'Так расслабляет'],
      rough: ['Нежнее!', 'Ай, мягче~', 'Полегче!'],
      pluck: ['Ой!', 'Ай!', 'Чуть-чуть больно!'],
      cool:  ['Прохладно~', 'Освежает!', 'Ах, холодок!'],
      done:  ['Вау!', 'Обожаю!', 'Сияю!', 'Идеально!'],
      idle:  ['Хрр…', 'Так спать хочется~'],
      warm:  ['Тёпленько~', 'Уютно…', 'Ммм, пушисто!'],
    },
    steps: {
      pad:        ['Стираем следы', 'Проведи ватным диском по каждому пятну.'],
      foam:       ['Взбиваем пену', 'Мягкими кругами вспень средство.'],
      scrub:      ['Нежный скраб', 'Медленные круги отполируют кожу.'],
      rinse:      ['Смываем', 'Проведи губкой по пене.'],
      maskApply:  ['Время маски', 'Нанеси маску кистью равномерно.'],
      maskRemove: ['Смываем маску', 'Сотри глину губкой.'],
      aloe:       ['Прохладное алоэ', 'Нанеси алоэ на покрасневшую кожу.'],
      toner:      ['Похлопай тоником', 'Нажимай на каждую светящуюся каплю.'],
      pat:        ['Хлоп-хлоп эссенция', 'Нажимай на капли, чтобы они впитались.'],
      pluck:      ['Аккуратные брови', 'Хватай каждый лишний волосок и тяни.'],
      peel:       ['Снимаем плёнку!', 'Возьмись за край у подбородка и тяни вверх.'],
      cucumber:   ['Огуречный перерыв', 'Перетащи кружочки огурца на глаза.'],
      patches:    ['Золотые патчи', 'Перетащи патчи под глаза.'],
      guasha:     ['Массаж гуаша', 'Веди камень по стрелкам.'],
      style:      ['Последний штрих', 'Выбери макияж и стикеры.'],
      wetHair:    ['Намочи волосы', 'Води душем по всем волосам.'],
      shampoo:    ['Шампунь', 'Массируй волосы медленными кругами.'],
      rinseHair:  ['Смой шампунь', 'Смой все пузырьки.'],
      dryHair:    ['Суши феном', 'Води тёплым феном по мокрым волосам.'],
      comb:       ['Расчеши', 'Веди расчёской ВНИЗ через каждый колтун.'],
      curl:       ['Мягкие локоны', 'Веди плойку по линиям.'],
      spray:      ['Лак для волос', 'Нажимай на блёстки, чтобы закрепить укладку.'],
      hairdo:     ['Новая причёска', 'Выбери причёску, которая ей понравится.'],
      foundation: ['Тональный крем', 'Растушуй его спонжем равномерно.'],
      eyeshadow:  ['Тени', 'Нанеси цвет кистью на оба века.'],
      blushOn:    ['Румяна', 'Мягко пройдись по щекам.'],
      lipstick:   ['Помада', 'Аккуратно накрась губы.'],
      outfit:     ['Наряд', 'Выбери одежду и украшения.'],
      sort:       ['Разложи по полкам', 'Перетащи каждое средство на свою полку.'],
      dress:      ['Одень её', 'Перетащи понравившуюся одежду на неё.'],
      jewels:     ['Украшения', 'Надень каждое украшение на своё место.'],
      bodyFoam:   ['Мытьё плеч', 'Вспень гель на плечах мягкими кругами.'],
      bodyRinse:  ['Смой пену', 'Смой всю пену с плеч.'],
    },
    stories: {
      doodle:   ['Младший брат разрисовал меня, пока я спала!', 'Вечеринка с аквагримом вышла из-под контроля…', 'Битва маркерами в школе. Я проиграла.'],
      glitter:  ['Диско-вечер! Блёстки там, где их быть не может.', 'Урок рукоделия взорвался у меня на лице.', 'Концерт — блёстки повсюду!'],
      sand:     ['Вернулась с моря — солёная и обгоревшая.', 'Весь день играла в пляжный волейбол!', 'Поездка в пустыню. Песок. Везде.'],
      mud:      ['Пробежала грязевой забег! Теперь вся надежда на тебя.', 'Весь день помогала в саду.', 'Поход по лесу под дождём. Упс.'],
      mascara:  ['Смотрела грустный фильм… тушь везде.', 'Смеялась до слёз — макияж поплыл!', 'По дороге попала под ливень!'],
      shelf:    ['У тебя на полках бардак! Наведи порядок, потом я.', 'Сначала прибери салон, я подожду~', 'Ого, кто уронил всю косметику?'],
      hairwash: ['Ветер, дождь и капюшон — на голове хаос.', 'Волосы после бассейна. Спасай!', 'Уснула с мокрой головой. Зря.'],
      makeup:   ['Первый день на новой работе. Сделай меня сияющей!', 'Сегодня фотосессия! Нужен гламур.', 'Вечером ужин с подругами~'],
      party:    ['Вечером танцы! Локоны и блеск?', 'День рождения лучшей подруги! Сделай меня милой.', 'Караоке-вечер — хочу пышную причёску!'],
      fullspa:  ['Поход закончился. Отмой меня ВСЮ, пожалуйста!', 'Играли в пейнтбол. Я в краске с головы до ног.', 'Выходные на ферме! Нужен полный спа.'],
      dressup:  ['Завтра важное собеседование. Поможешь с образом?', 'Иду в модное кафе. Наряди меня!', 'Семейная фотосессия! Причёска и наряд.'],
      glam:     ['Вечером красная дорожка! Прибери салон — и полный гламур!', 'Образ для свадьбы, пожалуйста — всё и сразу!', 'Неделя моды! Сделай из меня звезду.'],
    },
  },
};

SA.lang = 'en';
SA.t = function (key, vars) {
  const d = SA.I18N[SA.lang] || SA.I18N.en;
  let s = d[key] != null ? d[key] : (SA.I18N.en[key] != null ? SA.I18N.en[key] : key);
  if (vars) for (const k in vars) s = s.replace('{' + k + '}', vars[k]);
  return s;
};
SA.tStep = function (id) {
  const d = SA.I18N[SA.lang] || SA.I18N.en;
  return (d.steps && d.steps[id]) || SA.I18N.en.steps[id];
};
SA.tClient = function (id) {
  const d = SA.I18N[SA.lang] || SA.I18N.en;
  return (d.clients && d.clients[id]) || SA.I18N.en.clients[id];
};
// [name, story]; generated levels have a story key, and new clients carry their own name
SA.tLevel = function (L) {
  if (!L.story) return SA.tClient(L.client);
  const d = SA.I18N[SA.lang] || SA.I18N.en, list = (d.stories && d.stories[L.story]) || SA.I18N.en.stories[L.story];
  return [L.name ? L.name[SA.lang === 'ru' ? 1 : 0] : SA.tClient(L.client)[0], list[L.id % list.length]];
};
SA.tReact = function (kind) {
  const d = SA.I18N[SA.lang] || SA.I18N.en;
  const list = (d.react && d.react[kind]) || SA.I18N.en.react[kind];
  return list[Math.floor(Math.random() * list.length)];
};
