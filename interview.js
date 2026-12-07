// =============================================================
// 面談の雛形（2026-12-07 Daisuke「ポンと押したらそれをベースに色々聞いていけるように」）
// - 日本語・英語・クメール語。クメール語は Panha 校閲済みのもの（i18n/km_interview_review.md）だけを入れる
// - care は日本メンバーだけに見える「聞き方の注意」。本人に見せる画面には出さない
// - 質問を足すときは key を新しく作る（保存した面談は key で答えを持つため、既存の key の意味は変えない）
// =============================================================
window.INTERVIEW_TEMPLATES = {
  first: {
    title: '初回面談',
    intro: {
      ja: '言いたくないことは、言わなくて大丈夫です。あなたのことを知って、働きやすくするための話です。',
      en: "You don't have to answer anything you don't want to. We just want to know you better and make work easier for you.",
      km: "រឿងណាដែលអ្នកមិនចង់និយាយ មិនចាំបាច់និយាយក៏បាន។ យើងខ្ញុំគ្រាន់តែចង់ស្គាល់អ្នកឱ្យច្បាស់ជាងមុន ដើម្បីឱ្យការងារកាន់តែងាយស្រួលសម្រាប់អ្នក។",
    },
    thanks: {
      ja: '話してくれてありがとう。これからよろしくお願いします。',
      en: 'Thank you for talking with me. We look forward to working with you.',
      km: "អរគុណដែលបានជជែកជាមួយខ្ញុំ។ សូមធ្វើការជាមួយគ្នាពីពេលនេះតទៅ។",
    },
    questions: [
      { key: 'home', label: '住まい・通勤',
        ja: '今どこに住んでいますか？誰と住んでいますか？通勤は何で、何分くらいですか？',
        en: 'Where do you live now, and who do you live with? How do you get to work, and how long does it take?', km: "ឥឡូវនេះអ្នករស់នៅឯណា? រស់នៅជាមួយអ្នកណា? អ្នកមកធ្វើការដោយអ្វី ហើយប្រើពេលប្រហែលប៉ុន្មាននាទី?" },
      { key: 'family', label: '家族',
        ja: '家族のことを教えてください。両親のこと、兄弟は何人で、あなたは何番目ですか？',
        en: 'Tell me about your family. Your parents, and how many brothers and sisters do you have? Which one are you?', km: "សូមប្រាប់អំពីគ្រួសាររបស់អ្នក។ ឪពុកម្តាយ មានបងប្អូនប៉ុន្មាននាក់ ហើយអ្នកជាកូនទីប៉ុន្មាន?",
        care: '仕送りのことは、本人から話が出たときだけ聞く', copyTo: 'family' },
      { key: 'past', label: '学校・前の仕事',
        ja: 'どんな学校に行きましたか？前はどんな仕事をしていましたか？',
        en: 'What school did you go to? What work did you do before?', km: "អ្នកបានរៀនសាលាបែបណា? មុននេះ អ្នកធ្វើការងារអ្វី?",
        care: 'やめた理由は責めずに。言いにくそうなら次へ' },
      { key: 'why', label: 'この仕事を選んだ理由・心配',
        ja: 'この仕事を選んだのはなぜですか？心配なことはありますか？',
        en: 'Why did you choose this job? Is there anything you are worried about?', km: "ហេតុអ្វីបានជាអ្នកជ្រើសយកការងារនេះ? មានរឿងអ្វីដែលអ្នកបារម្ភឬទេ?" },
      { key: 'strengths', label: '得意・苦手・休みの日',
        ja: '得意なこと、苦手なことは何ですか？休みの日は何をしていますか？',
        en: 'What are you good at, and what is hard for you? What do you do on your days off?', km: "អ្នកពូកែអ្វី ហើយមានអ្វីដែលពិបាកសម្រាប់អ្នក? ថ្ងៃឈប់សម្រាក អ្នកធ្វើអ្វី?" },
      { key: 'health', label: '体調・食べもの',
        ja: '体の調子はどうですか？食べられないものや、私たちが知っておいた方がいいことはありますか？',
        en: "How is your health? Is there any food you can't eat, or anything we should know?", km: "សុខភាពរបស់អ្នកយ៉ាងម៉េចដែរ? មានអាហារអ្វីដែលអ្នកមិនអាចញ៉ាំឬទេ? មានរឿងអ្វីដែលយើងខ្ញុំគួរដឹងឬទេ?",
        care: '病名などは無理に聞かない。言いたくなければそれでよい' },
      { key: 'money', label: '給料の使い道・お金の困りごと',
        ja: '給料は主に何に使いますか？お金のことで困っていることはありますか？',
        en: 'What do you mainly use your salary for? Do you have any money worries?', km: "ប្រាក់ខែរបស់អ្នក ភាគច្រើនប្រើសម្រាប់អ្វី? មានរឿងលុយដែលធ្វើឱ្យអ្នកពិបាកចិត្តឬទេ?",
        care: '聞きすぎない。未成年には無理に聞かない（飛ばしてよい）' },
      { key: 'dream', label: '夢・日本への関心',
        ja: '1年後、5年後、どうなっていたいですか？日本や日本語に興味はありますか？',
        en: 'Where do you want to be in 1 year and in 5 years? Are you interested in Japan or Japanese?', km: "ក្រោយ 1 ឆ្នាំ និងក្រោយ 5 ឆ្នាំ អ្នកចង់ក្លាយជាយ៉ាងណា? អ្នកចាប់អារម្មណ៍ប្រទេសជប៉ុន ឬភាសាជប៉ុនដែរឬទេ?",
        copyTo: 'dreams' },
      { key: 'contact', label: '相談相手・呼び名',
        ja: '困ったとき、誰に相談しやすいですか？何と呼ばれたいですか？',
        en: 'When you have a problem, who is easy for you to talk to? What name would you like us to call you?', km: "ពេលមានបញ្ហា អ្នកងាយនិយាយជាមួយអ្នកណា? អ្នកចង់ឱ្យយើងខ្ញុំហៅអ្នកថាអ្វី?" },
      { key: 'ask', label: '会社に聞きたいこと',
        ja: '会社に聞きたいことや、お願いしたいことはありますか？',
        en: 'Do you have any questions or requests for the company?', km: "មានអ្វីដែលអ្នកចង់សួរក្រុមហ៊ុន ឬចង់សុំអ្វីឬទេ?" },
    ],
  },
};
