import test from 'node:test';
import assert from 'node:assert/strict';
import {scaleCoverage} from '../lib/escalas/coverage-policy.mjs';
const cases = [
  [
    "heber empty",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "empty"
  ],
  [
    "owner partial",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      }
    ],
    {
      "id": "8bb955e4-6f67-487c-9beb-f124ab264d80",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "partial"
  ],
  [
    "admin complete with pending",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      },
      {
        "musician_id": "3",
        "event_id": "e",
        "role": "Violino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "isAdmin": true
    },
    "complete"
  ],
  [
    "ordinary unchanged",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      },
      {
        "musician_id": "3",
        "event_id": "e",
        "role": "Violino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "other",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true,
      "canManageSchedules": true
    },
    null
  ],
  [
    "different workspace",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      },
      {
        "musician_id": "3",
        "event_id": "e",
        "role": "Violino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "other",
      "is_active": true
    },
    null
  ],
  [
    "personal fallback unknown",
    {
      "eventId": "e",
      "isGlobalAgenda": false,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    null
  ],
  [
    "wrong function",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      },
      {
        "musician_id": "4",
        "event_id": "e",
        "role": "Vocal Feminino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "partial"
  ],
  [
    "declined",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "declined",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "empty"
  ],
  [
    "backup",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "backup",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "empty"
  ],
  [
    "inactive",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": false
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "empty"
  ],
  [
    "wrong event",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "other",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "empty"
  ],
  [
    "sound only",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Som",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "empty"
  ],
  [
    "gender specific",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Duo",
      "instruments": "Voz feminina e piano"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "partial"
  ],
  [
    "duplicate musician",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino"
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Violino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "partial"
  ],
  [
    "reception different role",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino",
      "serviceSpecs": [
        {
          "roles": [
            "Voz",
            "Piano",
            "Violino"
          ],
          "formation": "Trio"
        },
        {
          "roles": [
            "Sax",
            "Piano"
          ],
          "formation": "Duo"
        }
      ]
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      },
      {
        "musician_id": "3",
        "event_id": "e",
        "role": "Violino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "partial"
  ],
  [
    "same roles across services",
    {
      "eventId": "e",
      "isGlobalAgenda": true,
      "formation": "Trio",
      "instruments": "Voz, piano e violino",
      "serviceSpecs": [
        {
          "roles": [
            "Voz",
            "Piano",
            "Violino"
          ],
          "formation": "Trio"
        },
        {
          "roles": [
            "Voz",
            "Piano"
          ],
          "formation": "Duo"
        }
      ]
    },
    [
      {
        "musician_id": "1",
        "event_id": "e",
        "role": "Vocal Masculino",
        "status": "confirmed",
        "is_active": true
      },
      {
        "musician_id": "2",
        "event_id": "e",
        "role": "Tecladista",
        "status": "pending",
        "is_active": true
      },
      {
        "musician_id": "3",
        "event_id": "e",
        "role": "Violino",
        "status": "confirmed",
        "is_active": true
      }
    ],
    {
      "id": "b74d3a6a-5565-4602-892f-7f9a9e29c13d",
      "workspace_id": "f36dcd9b-22a9-487a-bf2e-691d17bd6294",
      "is_active": true
    },
    "complete"
  ]
];
for (const [name,item,rows,member,expected] of cases) test(name,()=>assert.equal(scaleCoverage(item,rows,member)?.state??null,expected));
