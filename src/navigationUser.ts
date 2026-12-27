import {createContext,useContext} from 'react';
import type {User} from './types';
export const NavigationUser=createContext<User|null>(null);
export const useNavigationUser=()=>useContext(NavigationUser);
