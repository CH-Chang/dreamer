export const followLists = {
  followers: { title: '關注者', empty: '還沒有人關注' },
  following: { title: '關注中', empty: '還沒有關注任何人' },
}

export type FollowList = keyof typeof followLists

export const isFollowList = (value: string): value is FollowList => Object.hasOwn(followLists, value)
